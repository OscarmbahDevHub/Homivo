import { readdir, readFile } from "node:fs/promises";
import pg from "pg";

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
await db.query("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY)");

const dir = new URL("../src/db/migrations/", import.meta.url);
for (const name of (await readdir(dir)).sort()) {
  const done = await db.query("SELECT 1 FROM schema_migrations WHERE name = $1", [name]);
  if (done.rowCount) continue;
  await db.query("BEGIN");
  await db.query(await readFile(new URL(name, dir), "utf8"));
  await db.query("INSERT INTO schema_migrations VALUES ($1)", [name]);
  await db.query("COMMIT");
  console.log("Applied", name);
}
await db.end();
