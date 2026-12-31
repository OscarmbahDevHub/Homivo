import pg from "pg";

// sample homes for the demo: invented listings, safe to delete
const homes = [
  ["Modern downtown loft (Demo)", "rent", 2100, "Austin", 1, 1, 780, 30.265, -97.747, "Open-plan loft with in-unit laundry. One garage parking space. Cats allowed."],
  ["Family home with yard (Demo)", "sale", 525000, "Austin", 4, 2.5, 2300, 30.3005, -97.72, "Fenced backyard, two-car garage and a renovated kitchen."],
  ["Lakeview apartment (Demo)", "rent", 2450, "Chicago", 2, 2, 1100, 41.892, -87.615, "Lake views, gym and doorman. No parking included."],
  ["Brick townhouse (Demo)", "sale", 690000, "Denver", 3, 2, 1850, 39.75, -104.99, "Rooftop deck and attached garage."],
  ["Sunny studio (Demo)", "rent", 1650, "Seattle", 0, 1, 450, 47.615, -122.32, "Bright studio near transit. Pets not allowed."],
  ["Garden bungalow (Demo)", "sale", 415000, "Atlanta", 3, 2, 1500, 33.76, -84.37, "Front porch, garden and driveway parking."],
];

const email = process.argv[2]?.toLowerCase();
if (!email) throw new Error("Give the owner's email");

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
const owner = await db.query("SELECT id FROM users WHERE lower(email) = $1", [email]);
if (!owner.rows[0]) throw new Error("No user with that email");

let added = 0;
for (const home of homes) {
  // running this twice does not create duplicates
  const result = await db.query(
    `INSERT INTO properties (owner_id, title, listing_type, price, city, bedrooms,
       bathrooms, area_sqft, latitude, longitude, description, status)
     SELECT $1::uuid, $2::text, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'approved'
     WHERE NOT EXISTS (SELECT 1 FROM properties WHERE title = $2::text)`,
    [owner.rows[0].id, ...home],
  );
  added += result.rowCount ?? 0;
}
console.log(`Added ${added} sample homes`);
await db.end();