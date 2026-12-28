import type { RequestHandler } from "express";
import jwt from "jsonwebtoken";

const secret = process.env.JWT_SECRET ?? "";
if (secret.length < 32) throw new Error("JWT_SECRET is missing or too short");

export function signAccessToken(userId: string, role: string) {
  return jwt.sign({ role }, secret, { subject: userId, expiresIn: "15m" });
}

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
