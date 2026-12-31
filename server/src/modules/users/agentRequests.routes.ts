import { Router } from "express";
import { z } from "zod";
import { db } from "../../db/pool.js";
import { blockDemo, requireAuth, requireRole } from "../../middleware/auth.js";

export const agentRequestsRouter = Router();
agentRequestsRouter.use(requireAuth); // every route needs login

// Buyer asks to become an agent
agentRequestsRouter.post("/", requireRole("buyer"), blockDemo, async (_req, res) => {
  const result = await db.query(
    `INSERT INTO agent_requests (user_id) VALUES ($1)
     ON CONFLICT DO NOTHING RETURNING id, status`,
    [res.locals.user.id],
  );
  if (!result.rows[0]) {
    res.status(409).json({ error: "You already have a pending request" });
    return;
  }
  res.status(201).json({ request: result.rows[0] });
});

// Admin sees pending requests
agentRequestsRouter.get("/", requireRole("admin"), async (_req, res) => {
  const result = await db.query(
    `SELECT r.id, u.name, u.email, r.created_at
     FROM agent_requests r JOIN users u ON u.id = r.user_id
     WHERE r.status = 'pending' ORDER BY r.created_at`,
  );
  res.json({ requests: result.rows });
});

const idSchema = z.uuid();
const reviewSchema = z.object({ status: z.enum(["approved", "rejected"]) });

// Admin approves or rejects
agentRequestsRouter.patch("/:id", requireRole("admin"), async (req, res) => {
  const id = idSchema.safeParse(req.params.id);
  const body = reviewSchema.safeParse(req.body);
  if (!id.success || !body.success) {
    res.status(400).json({ error: "Send a valid id and status" });
    return;
  }
  // one statement: the review and role change succeed or fail together
  const result = await db.query(
    `WITH reviewed AS (
       UPDATE agent_requests SET status = $1, reviewed_by = $2
       WHERE id = $3 AND status = 'pending'
       RETURNING id, user_id, status
     ), promoted AS (
       UPDATE users SET role = 'agent'
       WHERE role = 'buyer'
         AND id IN (SELECT user_id FROM reviewed WHERE status = 'approved')
     )
     SELECT id, status FROM reviewed`,
    [body.data.status, res.locals.user.id, id.data],
  );
  if (!result.rows[0]) {
    res.status(404).json({ error: "No pending request with that id" });
    return;
  }
  res.json({ request: result.rows[0] });
});