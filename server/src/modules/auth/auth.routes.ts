import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { Router, type CookieOptions, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { db } from "../../db/pool.js";
import { requireAuth, signAccessToken } from "../../middleware/auth.js";

export const authRouter = Router();

const email = z.string().trim().toLowerCase().pipe(z.email());
const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email,
  password: z.string().min(8).max(72),
});
const loginSchema = z.object({ email, password: z.string().max(72) });

// Behind Vercel, many visitors can share one IP address, so logins are
// counted per email: 10 wrong passwords lock only that email for a while.
const window = 15 * 60 * 1000;
const loginLimiter = rateLimit({
  windowMs: window,
  limit: 10,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => String(req.body?.email ?? "").trim().toLowerCase(),
});
// a wider safety net against someone trying many emails or mass sign-ups
const registerLimiter = rateLimit({ windowMs: window, limit: 100 });
const loginNet = rateLimit({ windowMs: window, limit: 200, skipSuccessfulRequests: true });
const cookieOptions: CookieOptions = {
  httpOnly: true,
  sameSite: "strict",
  secure: process.env.NODE_ENV === "production",
  path: "/api/auth",
};
const week = 7 * 24 * 60 * 60 * 1000;
const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const dummyHash = bcrypt.hashSync("not-a-real-password", 12);

type User = { id: string; name: string; email: string; role: string };

async function startSession(res: Response, user: User) {
  const token = randomBytes(32).toString("hex");
  await db.query(
    "INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)",
    [user.id, hash(token), new Date(Date.now() + week)],
  );
  res.cookie("refreshToken", token, { ...cookieOptions, maxAge: week });
  return { user, accessToken: signAccessToken(user.id, user.role) };
}

authRouter.post("/register", registerLimiter, async (req, res) => {
  const input = registerSchema.safeParse(req.body);
  if (!input.success) {
    res.status(400).json({ error: "Check your name, email and password (8+ characters)" });
    return;
  }
  const { name, email, password } = input.data;
  const passwordHash = await bcrypt.hash(password, 12);
  // role is never read from the request, so it is always "buyer"
  const result = await db.query<User>(
    `INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)
     ON CONFLICT DO NOTHING RETURNING id, name, email, role`,
    [name, email, passwordHash],
  );
  if (!result.rows[0]) {
    res.status(409).json({ error: "Email is already registered" });
    return;
  }
  res.status(201).json(await startSession(res, result.rows[0]));
});

authRouter.post("/login", loginNet, loginLimiter, async (req, res) => {
  const input = loginSchema.safeParse(req.body);
  if (!input.success) {
    res.status(400).json({ error: "Email and password are required" });
    return;
  }
  const result = await db.query<User & { password_hash: string }>(
    "SELECT id, name, email, role, password_hash FROM users WHERE lower(email) = $1",
    [input.data.email],
  );
  const found = result.rows[0];
  const ok = await bcrypt.compare(input.data.password, found?.password_hash ?? dummyHash);
  if (!found || !ok) {
    res.status(401).json({ error: "Wrong email or password" });
    return;
  }
  const { password_hash, ...user } = found;
  res.json(await startSession(res, user));
});

authRouter.post("/refresh", async (req, res) => {
  const token: string = req.cookies.refreshToken ?? "";
  // revoke and read in one step, so each refresh token works only once
  const used = await db.query<{ user_id: string }>(
    `UPDATE refresh_tokens SET revoked_at = now()
     WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > now()
     RETURNING user_id`,
    [hash(token)],
  );
  if (!used.rows[0]) {
    res.status(401).json({ error: "Please log in" });
    return;
  }
  const result = await db.query<User>(
    "SELECT id, name, email, role FROM users WHERE id = $1",
    [used.rows[0].user_id],
  );
  res.json(await startSession(res, result.rows[0]));
});

authRouter.post("/logout", async (req, res) => {
  const token: string = req.cookies.refreshToken ?? "";
  await db.query(
    "UPDATE refresh_tokens SET revoked_at = now() WHERE token_hash = $1",
    [hash(token)],
  );
  res.clearCookie("refreshToken", cookieOptions);
  res.status(204).end();
});

authRouter.get("/me", requireAuth, async (_req, res) => {
  const result = await db.query<User>(
    "SELECT id, name, email, role FROM users WHERE id = $1",
    [res.locals.user.id],
  );
  if (!result.rows[0]) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  res.json({ user: result.rows[0] });
});
