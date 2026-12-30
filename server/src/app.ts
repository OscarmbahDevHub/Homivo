import cookieParser from "cookie-parser";
import express, { type ErrorRequestHandler } from "express";
import { db } from "./db/pool.js";
import { adminRouter } from "./modules/admin/admin.routes.js";
import { aiRouter } from "./modules/ai/ai.routes.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { imagesRouter } from "./modules/properties/images.routes.js";
import { propertiesRouter } from "./modules/properties/properties.routes.js";
import { savedRouter } from "./modules/saved/saved.routes.js";
import { agentRequestsRouter } from "./modules/users/agentRequests.routes.js";

export const app = express();

app.set("trust proxy", 1);
app.use(express.json({ limit: "20kb" }));
app.use(cookieParser());

app.get("/api/health", async (_req, res) => {
  await db.query("SELECT 1");
  res.json({ status: "ok", database: "connected" });
});

app.use("/api/auth", authRouter);
app.use("/api/agent-requests", agentRequestsRouter);
app.use("/api/properties/:id/images", imagesRouter);
app.use("/api/properties", propertiesRouter);
app.use("/api/saved", savedRouter);
app.use("/api/ai", aiRouter);
app.use("/api/admin", adminRouter);

const onError: ErrorRequestHandler = (err, _req, res, _next) => {
  const status = err.status ?? 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? "Server error" : "Bad request" });
};
app.use(onError);