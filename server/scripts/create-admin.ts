import pg from "pg";

// 1. Get the email typed after the command
const email = process.argv[2]?.toLowerCase();
if (!email) {
  console.error("Please give an email");
  process.exit(1);
}

// 2. Connect to the database
const db = new pg.Client({
  connectionString: process.env.DATABASE_URL,
});
await db.connect();

// 3. Make that user an admin
const result = await db.query(
  "UPDATE users SET role = 'admin' WHERE lower(email) = $1",
  [email],
);
console.log(result.rowCount ? "Admin created" : "No user with that email");

await db.end();