import cookieParser from "cookie-parser";
import express, { type ErrorRequestHandler } from "express";
import { db } from "./db/pool.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { agentRequestsRouter } from "./modules/users/agentRequests.routes.js";

export const app = express();

// 1. Read JSON bodies and cookies
app.use(express.json({ limit: "20kb" }));
app.use(cookieParser());

// 2. Routes
app.get("/api/health", async (_req, res) => {
  await db.query("SELECT 1");
  res.json({ status: "ok", database: "connected" });
});

app.use("/api/auth", authRouter);
app.use("/api/agent-requests", agentRequestsRouter);

// 3. Catch errors last, without leaking details
const onError: ErrorRequestHandler = (err, _req, res, _next) => {
  const status = err.status ?? 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? "Server error" : "Bad request" });
};
app.use(onError);