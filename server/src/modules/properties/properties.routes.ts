import { Router } from "express";
import { z } from "zod";
import { db } from "../../db/pool.js";
import { blockDemo, isDemo, requireAuth, requireRole } from "../../middleware/auth.js";

export const propertiesRouter = Router();

// only tour sites we trust may be shown inside our pages
const tourHosts = ["my.matterport.com", "kuula.co", "www.youtube.com"];
const tourUrl = z
  .url({ protocol: /^https$/ })
  .max(500)
  .refine((link) => URL.canParse(link) && tourHosts.includes(new URL(link).hostname));

const propertyType = z.enum(["apartment", "penthouse", "house"]);

const fields = z.object({
  propertyType: propertyType.optional(),
  title: z.string().trim().min(5).max(120),
  listingType: z.enum(["sale", "rent"]),
  price: z.number().positive().max(9_999_999_999),
  city: z.string().trim().min(2).max(80),
  description: z.string().trim().max(3000).optional(),
  address: z.string().trim().max(200).optional(),
  bedrooms: z.number().int().min(0).max(50).optional(),
  bathrooms: z.number().min(0).max(50).multipleOf(0.5).optional(),
  areaSqft: z.number().int().positive().max(1_000_000).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  tourUrl: tourUrl.optional(),
});
const changes = fields.partial().extend({
  status: z.enum(["pending", "approved", "rejected"]).optional(),
});
const idSchema = z.uuid();
const canManage = [requireAuth, requireRole("agent", "admin")];
// latitude and longitude only make sense together
const halfLocation = (p: { latitude?: number; longitude?: number }) =>
  (p.latitude === undefined) !== (p.longitude === undefined);

const columns = `id, title, listing_type, property_type, price, city, address, description,
  bedrooms, bathrooms, area_sqft, latitude, longitude, tour_url,
  (SELECT coalesce(json_agg(json_build_object('id', i.id, 'url', i.url)
     ORDER BY i.created_at), '[]')
   FROM property_images i WHERE i.property_id = properties.id) AS images`;

// Search filters: everything is optional
const search = z.object({
  city: z.string().trim().min(1).max(80).optional(),
  listingType: z.enum(["sale", "rent"]).optional(),
  propertyType: propertyType.optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  bedrooms: z.coerce.number().int().min(0).optional(),
  // the edges of the visible map: send all four or none
  north: z.coerce.number().min(-90).max(90).optional(),
  south: z.coerce.number().min(-90).max(90).optional(),
  east: z.coerce.number().min(-180).max(180).optional(),
  west: z.coerce.number().min(-180).max(180).optional(),
  sort: z.enum(["newest", "price_asc", "price_desc"]).default("newest"),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});
// only these exact strings can ever reach ORDER BY
const sorting = {
  newest: "created_at DESC, id",
  price_asc: "price ASC, id",
  price_desc: "price DESC, id",
};

// Public: search approved listings
propertiesRouter.get("/", async (req, res) => {
  const input = search.safeParse(req.query);
  if (!input.success) {
    res.status(400).json({ error: "Check your search filters" });
    return;
  }
  const f = input.data;
  const edges = [f.north, f.south, f.east, f.west];
  const sent = edges.filter((edge) => edge !== undefined).length;
  if (sent !== 0 && sent !== 4) {
    res.status(400).json({ error: "Send north, south, east and west together" });
    return;
  }
  const where = `WHERE status = 'approved'
    AND ($1::text IS NULL OR lower(city) = lower($1))
    AND ($2::text IS NULL OR listing_type = $2)
    AND ($3::numeric IS NULL OR price >= $3)
    AND ($4::numeric IS NULL OR price <= $4)
    AND ($5::int IS NULL OR bedrooms >= $5)
    AND ($6::float8 IS NULL OR
      (latitude BETWEEN $7 AND $6 AND longitude BETWEEN $9 AND $8))
    AND ($10::text IS NULL OR property_type = $10)`;
  const values = [f.city, f.listingType, f.minPrice, f.maxPrice, f.bedrooms, ...edges, f.propertyType];

  const count = await db.query(
    `SELECT count(*)::int AS total FROM properties ${where}`,
    values,
  );
  const result = await db.query(
    `SELECT ${columns} FROM properties ${where}
     ORDER BY ${sorting[f.sort]} LIMIT $11 OFFSET $12`,
    [...values, f.limit, (f.page - 1) * f.limit],
  );
  res.json({
    properties: result.rows,
    total: count.rows[0].total,
    page: f.page,
    pages: Math.ceil(count.rows[0].total / f.limit),
  });
});

// Agent or admin sees their own listings, including pending ones
// (must stay above "/:id", or "mine" would be read as an id)
propertiesRouter.get("/mine", ...canManage, async (_req, res) => {
  const result = await db.query(
    `SELECT ${columns}, status FROM properties
     WHERE owner_id = $1 ORDER BY created_at DESC`,
    [res.locals.user.id],
  );
  res.json({ properties: result.rows });
});

// Public: one approved listing
propertiesRouter.get("/:id", async (req, res) => {
  const id = idSchema.safeParse(req.params.id);
  const result = id.success
    ? await db.query(
        `SELECT ${columns} FROM properties WHERE id = $1 AND status = 'approved'`,
        [id.data],
      )
    : null;
  if (!result?.rows[0]) {
    res.status(404).json({ error: "Property not found" });
    return;
  }
  res.json({ property: result.rows[0] });
});

// Agent or admin creates a listing
propertiesRouter.post("/", ...canManage, async (req, res) => {
  const input = fields.safeParse(req.body);
  if (!input.success || halfLocation(input.data)) {
    res.status(400).json({ error: "Check title, listingType, price, city and location" });
    return;
  }
  const p = input.data;
  if (await isDemo(res.locals.user.id)) {
    const count = await db.query(
      "SELECT count(*)::int AS total FROM properties WHERE owner_id = $1",
      [res.locals.user.id],
    );
    if (count.rows[0].total >= 5) {
      res.status(403).json({ error: "The demo agent can have up to 5 listings" });
      return;
    }
  }
  // the owner comes from the token, never from the request body
  const result = await db.query(
    `INSERT INTO properties (owner_id, title, listing_type, price, city,
       description, address, bedrooms, bathrooms, area_sqft, latitude, longitude, tour_url,
       property_type)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING *`,
    [res.locals.user.id, p.title, p.listingType, p.price, p.city,
      p.description ?? "", p.address ?? "", p.bedrooms ?? 0, p.bathrooms ?? 0, p.areaSqft,
      p.latitude, p.longitude, p.tourUrl, p.propertyType ?? "house"],
  );
  res.status(201).json({ property: result.rows[0] });
});

// Owner or admin edits
propertiesRouter.patch("/:id", ...canManage, async (req, res) => {
  const id = idSchema.safeParse(req.params.id);
  const input = changes.safeParse(req.body);
  if (
    !id.success ||
    !input.success ||
    Object.keys(input.data).length === 0 ||
    halfLocation(input.data)
  ) {
    res.status(400).json({ error: "Send a valid id and at least one change" });
    return;
  }
  const p = input.data;
  const isAdmin = res.locals.user.role === "admin";
  // an agent's edit goes back to "pending" for the admin to check again
  const result = await db.query(
    `UPDATE properties SET
       title = COALESCE($1, title),
       listing_type = COALESCE($2, listing_type),
       price = COALESCE($3, price),
       city = COALESCE($4, city),
       status = CASE WHEN $5::boolean THEN COALESCE($6, status) ELSE 'pending' END,
       description = COALESCE($9, description),
       address = COALESCE($10, address),
       bedrooms = COALESCE($11, bedrooms),
       bathrooms = COALESCE($12, bathrooms),
       area_sqft = COALESCE($13, area_sqft),
       latitude = COALESCE($14, latitude),
       longitude = COALESCE($15, longitude),
       tour_url = COALESCE($16, tour_url),
       property_type = COALESCE($17, property_type)
     WHERE id = $7 AND ($5::boolean OR owner_id = $8)
     RETURNING *`,
    [p.title, p.listingType, p.price, p.city, isAdmin, p.status, id.data,
      res.locals.user.id, p.description, p.address, p.bedrooms, p.bathrooms, p.areaSqft,
      p.latitude, p.longitude, p.tourUrl, p.propertyType],
  );
  if (!result.rows[0]) {
    res.status(404).json({ error: "Property not found" });
    return;
  }
  res.json({ property: result.rows[0] });
});

// Owner or admin deletes
propertiesRouter.delete("/:id", ...canManage, blockDemo, async (req, res) => {
  const id = idSchema.safeParse(req.params.id);
  if (!id.success) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  const result = await db.query(
    "DELETE FROM properties WHERE id = $1 AND ($2::boolean OR owner_id = $3)",
    [id.data, res.locals.user.role === "admin", res.locals.user.id],
  );
  if (!result.rowCount) {
    res.status(404).json({ error: "Property not found" });
    return;
  }
  res.status(204).end();
});