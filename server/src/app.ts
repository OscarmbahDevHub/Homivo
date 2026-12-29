import cookieParser from "cookie-parser";
import express, { type ErrorRequestHandler } from "express";
import { db } from "./db/pool.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { propertiesRouter } from "./modules/properties/properties.routes.js";
import { agentRequestsRouter } from "./modules/users/agentRequests.routes.js";

export const app = express();

// Render sits in front of the app: this lets us see each visitor's real IP
app.set("trust proxy", 1);

app.use(express.json({ limit: "20kb" }));
app.use(cookieParser());

app.get("/api/health", async (_req, res) => {
  await db.query("SELECT 1");
  res.json({ status: "ok", database: "connected" });
});

app.use("/api/auth", authRouter);
app.use("/api/agent-requests", agentRequestsRouter);
app.use("/api/properties", propertiesRouter);

const onError: ErrorRequestHandler = (err, _req, res, _next) => {
  const status = err.status ?? 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? "Server error" : "Bad request" });
};
app.use(onError);