import { Router } from "express";
import { db } from "../../db/pool.js";
import { requireAuth, requireRole } from "../../middleware/auth.js";

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole("admin"));

// listings waiting for approval
adminRouter.get("/properties/pending", async (_req, res) => {
  const result = await db.query(
    `SELECT p.id, p.title, p.price, p.city, p.description, p.tour_url,
       u.name AS owner,
       (SELECT coalesce(json_agg(i.url ORDER BY i.created_at), '[]')
        FROM property_images i WHERE i.property_id = p.id) AS photos
     FROM properties p JOIN users u ON u.id = p.owner_id
     WHERE p.status = 'pending' ORDER BY p.created_at`,
  );
  res.json({ properties: result.rows });
});