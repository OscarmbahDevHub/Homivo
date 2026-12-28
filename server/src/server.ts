import express from "express";
import pg from "pg";

const app = express();
const db = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
});

app.get("/api/health", async (_req, res) => {
  await db.query("SELECT 1");
  res.json({ status: "ok", database: "connected" });
});

const port = Number(process.env.PORT) || 4000;
app.listen(port, () => console.log(`API on ${port}`));
