import type { RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { db } from "../db/pool.js";

const secret = process.env.JWT_SECRET ?? "";
if (secret.length < 32) throw new Error("JWT_SECRET is missing or too short");

export function signAccessToken(userId: string, role: string) {
  return jwt.sign({ role }, secret, { subject: userId, expiresIn: "15m" });
}

// Who are you? (authentication)
export const requireAuth: RequestHandler = (req, res, next) => {
  const token = req.headers.authorization?.replace("Bearer ", "");
  try {
    const data = jwt.verify(token ?? "", secret, {
      algorithms: ["HS256"],
    }) as jwt.JwtPayload;
    res.locals.user = { id: data.sub, role: data.role };
    next();
  } catch {
    res.status(401).json({ error: "Please log in" });
  }
};

// What are you allowed to do? (authorization)
export function requireRole(...roles: string[]): RequestHandler {
  return async (_req, res, next) => {
    const result = await db.query("SELECT role FROM users WHERE id = $1", [
      res.locals.user.id,
    ]);
    const role = result.rows[0]?.role;
    if (!roles.includes(role)) {
      res.status(403).json({ error: "You are not allowed to do this" });
      return;
    }
    res.locals.user.role = role;
    next();
  };
}

// demo accounts are shared by strangers, so some actions are switched off
export const demoDomain = "@homivo.demo";

export async function isDemo(userId: string) {
  const result = await db.query("SELECT email FROM users WHERE id = $1", [userId]);
  return Boolean(result.rows[0]?.email.endsWith(demoDomain));
}

export const blockDemo: RequestHandler = async (_req, res, next) => {
  if (await isDemo(res.locals.user.id)) {
    res.status(403).json({ error: "This is turned off for demo accounts" });
    return;
  }
  next();
};
