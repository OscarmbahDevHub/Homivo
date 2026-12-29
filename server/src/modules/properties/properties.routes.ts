import { Router } from "express";
import { z } from "zod";
import { db } from "../../db/pool.js";
import { requireAuth, requireRole } from "../../middleware/auth.js";

export const propertiesRouter = Router();

const fields = z.object({
  title: z.string().trim().min(5).max(120),
  listingType: z.enum(["sale", "rent"]),
  price: z.number().positive().max(9_999_999_999),
  city: z.string().trim().min(2).max(80),
});
const changes = fields.partial().extend({
  status: z.enum(["pending", "approved", "rejected"]).optional(),
});
const idSchema = z.uuid();
const canManage = [requireAuth, requireRole("agent", "admin")];

// Public: only approved listings
propertiesRouter.get("/", async (_req, res) => {
  const result = await db.query(
    `SELECT id, title, listing_type, price, city FROM properties
     WHERE status = 'approved' ORDER BY created_at DESC LIMIT 50`,
  );
  res.json({ properties: result.rows });
});

// Agent or admin creates a listing
propertiesRouter.post("/", ...canManage, async (req, res) => {
  const input = fields.safeParse(req.body);
  if (!input.success) {
    res.status(400).json({ error: "Check title, listingType, price and city" });
    return;
  }
  const { title, listingType, price, city } = input.data;
  // the owner comes from the token, never from the request body
  const result = await db.query(
    `INSERT INTO properties (owner_id, title, listing_type, price, city)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [res.locals.user.id, title, listingType, price, city],
  );
  res.status(201).json({ property: result.rows[0] });
});

// Owner or admin edits
propertiesRouter.patch("/:id", ...canManage, async (req, res) => {
  const id = idSchema.safeParse(req.params.id);
  const input = changes.safeParse(req.body);
  if (!id.success || !input.success || Object.keys(input.data).length === 0) {
    res.status(400).json({ error: "Send a valid id and at least one change" });
    return;
  }
  const { title, listingType, price, city, status } = input.data;
  const isAdmin = res.locals.user.role === "admin";
  // an agent's edit goes back to "pending" for the admin to check again
  const result = await db.query(
    `UPDATE properties SET
       title = COALESCE($1, title),
       listing_type = COALESCE($2, listing_type),
       price = COALESCE($3, price),
       city = COALESCE($4, city),
       status = CASE WHEN $5::boolean THEN COALESCE($6, status) ELSE 'pending' END
     WHERE id = $7 AND ($5::boolean OR owner_id = $8)
     RETURNING *`,
    [title, listingType, price, city, isAdmin, status, id.data, res.locals.user.id],
  );
  if (!result.rows[0]) {
    res.status(404).json({ error: "Property not found" });
    return;
  }
  res.json({ property: result.rows[0] });
});

// Owner or admin deletes
propertiesRouter.delete("/:id", ...canManage, async (req, res) => {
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