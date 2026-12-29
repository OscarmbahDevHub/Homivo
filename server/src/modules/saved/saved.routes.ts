import { Router } from "express";
import { z } from "zod";
import { db } from "../../db/pool.js";
import { requireAuth } from "../../middleware/auth.js";

export const savedRouter = Router();
savedRouter.use(requireAuth);

const idSchema = z.uuid();

// My saved homes
savedRouter.get("/", async (_req, res) => {
  const result = await db.query(
    `SELECT p.id, p.title, p.listing_type, p.price, p.city, p.bedrooms, p.bathrooms
     FROM saved_properties s JOIN properties p ON p.id = s.property_id
     WHERE s.user_id = $1 AND p.status = 'approved'
     ORDER BY s.created_at DESC`,
    [res.locals.user.id],
  );
  res.json({ properties: result.rows });
});

// Save a home
savedRouter.put("/:propertyId", async (req, res) => {
  const id = idSchema.safeParse(req.params.propertyId);
  const found = id.success
    ? await db.query(
        "SELECT 1 FROM properties WHERE id = $1 AND status = 'approved'",
        [id.data],
      )
    : null;
  if (!found?.rowCount) {
    res.status(404).json({ error: "Property not found" });
    return;
  }
  await db.query(
    `INSERT INTO saved_properties (user_id, property_id) VALUES ($1, $2)
     ON CONFLICT DO NOTHING`,
    [res.locals.user.id, id.data],
  );
  res.status(204).end();
});

// Remove a saved home
savedRouter.delete("/:propertyId", async (req, res) => {
  const id = idSchema.safeParse(req.params.propertyId);
  if (!id.success) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  await db.query(
    "DELETE FROM saved_properties WHERE user_id = $1 AND property_id = $2",
    [res.locals.user.id, id.data],
  );
  res.status(204).end();
});