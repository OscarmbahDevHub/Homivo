// Fills the site with 35 invented demo homes and their photos.
// Use: npx tsx --env-file=.env scripts/seed.ts <admin email> <photo folder>
// Running it again is safe: it does not create duplicates.
import { createHash } from "node:crypto";
import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { v2 as cloudinary } from "cloudinary";
import pg from "pg";

// where each city sits on the map
const cities: Record<string, [number, number]> = {
  Austin: [30.2672, -97.7431],
  Chicago: [41.8818, -87.6231],
  Denver: [39.7392, -104.9903],
  Seattle: [47.6062, -122.3321],
  Atlanta: [33.749, -84.388],
  Miami: [25.7743, -80.1937],
  Boston: [42.3601, -71.0589],
  "New York": [40.7306, -73.9866],
};

type Type = "apartment" | "penthouse" | "house";
type Home = [
  title: string, type: Type, listing: "sale" | "rent", price: number,
  city: string, area: string, beds: number, baths: number, sqft: number,
  description: string,
];

const homes: Home[] = [
  // 10 flats for rent
  ["Modern downtown loft", "apartment", "rent", 2100, "Austin", "Downtown", 1, 1, 780, "Open-plan loft with in-unit laundry. One garage parking space. Cats allowed."],
  ["Lakeview apartment", "apartment", "rent", 2450, "Chicago", "Streeterville", 2, 2, 1100, "Lake views, gym and doorman. No parking included."],
  ["Sunny studio", "apartment", "rent", 1650, "Seattle", "Capitol Hill", 0, 1, 450, "Bright studio near transit. Pets not allowed."],
  ["Riverside one-bedroom", "apartment", "rent", 1850, "Austin", "East Riverside", 1, 1, 690, "Balcony, pool and bike storage. Dogs and cats welcome."],
  ["Brickell bay flat", "apartment", "rent", 3200, "Miami", "Brickell", 2, 2, 1050, "Floor-to-ceiling windows, rooftop pool and one parking space."],
  ["Back Bay classic", "apartment", "rent", 2900, "Boston", "Back Bay", 1, 1, 720, "High ceilings and hardwood floors in a historic building. Heat included."],
  ["Midtown two-bedroom", "apartment", "rent", 2300, "Atlanta", "Midtown", 2, 2, 1080, "Walk to the park. Gym, parking deck and package lockers."],
  ["Highland corner flat", "apartment", "rent", 2150, "Denver", "Highland", 2, 1, 900, "Corner unit with mountain views and in-unit laundry."],
  ["East Village walk-up", "apartment", "rent", 3400, "New York", "East Village", 1, 1, 600, "Third-floor walk-up with exposed brick. No elevator. Cats allowed."],
  ["Logan Square retreat", "apartment", "rent", 1900, "Chicago", "Logan Square", 2, 1, 950, "Quiet tree-lined street with a shared back garden. Street parking."],
  // 5 penthouses
  ["Skyline penthouse", "penthouse", "rent", 7500, "Miami", "Downtown", 3, 3, 2400, "Private rooftop terrace with bay views, two parking spaces and concierge."],
  ["Central Park South penthouse", "penthouse", "sale", 4850000, "New York", "Midtown", 3, 3.5, 2900, "Wraparound terrace, private elevator and full-time doorman."],
  ["Gold Coast penthouse", "penthouse", "sale", 1950000, "Chicago", "Gold Coast", 3, 2.5, 2600, "Lake views from every room, fireplace and two garage spaces."],
  ["Harbor view penthouse", "penthouse", "rent", 8200, "Boston", "Seaport", 2, 2, 1900, "Harbor views, chef's kitchen and a large private balcony."],
  ["Sixth Street penthouse", "penthouse", "rent", 6200, "Austin", "Downtown", 3, 2.5, 2100, "Two-level penthouse with terrace and skyline views."],
  // 20 houses for sale
  ["Family home with yard", "house", "sale", 525000, "Austin", "Mueller", 4, 2.5, 2300, "Fenced backyard, two-car garage and a renovated kitchen."],
  ["Brick townhouse", "house", "sale", 690000, "Denver", "Five Points", 3, 2, 1850, "Rooftop deck and attached garage."],
  ["Garden bungalow", "house", "sale", 415000, "Atlanta", "Grant Park", 3, 2, 1500, "Front porch, garden and driveway parking."],
  ["Craftsman on a corner lot", "house", "sale", 875000, "Seattle", "Ballard", 3, 2, 1780, "Restored woodwork, covered porch and a detached studio."],
  ["Hill Country modern", "house", "sale", 980000, "Austin", "Westlake", 4, 3.5, 3200, "Pool, home office and wide hill views."],
  ["South Congress cottage", "house", "sale", 610000, "Austin", "Travis Heights", 2, 2, 1200, "Walkable cottage with a shaded deck."],
  ["Lincoln Park greystone", "house", "sale", 1450000, "Chicago", "Lincoln Park", 4, 3.5, 3400, "Updated greystone with finished basement and garage."],
  ["Portage Park starter home", "house", "sale", 385000, "Chicago", "Portage Park", 3, 1.5, 1350, "Brick bungalow with a new roof and fenced yard."],
  ["Washington Park Victorian", "house", "sale", 1120000, "Denver", "Washington Park", 4, 3, 2750, "Period details, updated systems and a mature garden."],
  ["Sloan Lake duplex-style home", "house", "sale", 745000, "Denver", "Sloan Lake", 3, 2.5, 2000, "Open living space and a rooftop patio near the lake."],
  ["Queen Anne view house", "house", "sale", 1380000, "Seattle", "Queen Anne", 4, 3, 2900, "Mountain and water views with a large deck."],
  ["West Seattle rambler", "house", "sale", 640000, "Seattle", "West Seattle", 3, 1.5, 1400, "Single-level living with a big backyard."],
  ["Decatur family house", "house", "sale", 565000, "Atlanta", "Decatur", 4, 3, 2500, "Screened porch, two-car garage and a quiet cul-de-sac."],
  ["Buckhead estate", "house", "sale", 1690000, "Atlanta", "Buckhead", 5, 4.5, 4800, "Gated drive, pool and guest suite."],
  ["Coral Way villa", "house", "sale", 920000, "Miami", "Coral Way", 3, 2, 1900, "Tiled courtyard, impact windows and driveway parking."],
  ["Coconut Grove hideaway", "house", "sale", 1550000, "Miami", "Coconut Grove", 4, 3, 2700, "Tropical garden and pool close to the marina."],
  ["Jamaica Plain two-family", "house", "sale", 1180000, "Boston", "Jamaica Plain", 5, 3, 3100, "Live in one unit and rent the other."],
  ["Dorchester colonial", "house", "sale", 720000, "Boston", "Dorchester", 4, 2, 2100, "Front porch, off-street parking and a new kitchen."],
  ["Park Slope brownstone", "house", "sale", 2950000, "New York", "Park Slope", 4, 3.5, 3300, "Classic stoop, original details and a private garden."],
  ["Astoria brick home", "house", "sale", 1150000, "New York", "Astoria", 3, 2, 1650, "Finished basement and a small paved yard."],
];

const [email, folder] = [process.argv[2]?.toLowerCase(), process.argv[3]];
if (!email || !folder) throw new Error("Give the admin's email and your photo folder");

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

type Photo = { url: string; publicId: string };

// uploads every picture in one folder (an empty list if it does not exist)
async function upload(dir: string) {
  const names = await readdir(dir).catch(() => [] as string[]);
  const photos: Photo[] = [];
  for (const name of names.sort()) {
    if (!/\.(jpe?g|png|webp)$/i.test(name)) continue;
    const path = join(dir, name);
    if ((await stat(path)).size > 10 * 1024 * 1024) {
      console.log("Skipped (over 10 MB):", name);
      continue;
    }
    // the same picture always gets the same id, so it is stored once
    const id = createHash("sha1").update(await readFile(path)).digest("hex").slice(0, 16);
    const result = await cloudinary.uploader.upload(path, {
      public_id: `homivo/demo/${id}`,
      overwrite: false,
      transformation: { width: 1600, crop: "limit" }, // keeps pages fast
    });
    photos.push({ url: result.secure_url, publicId: result.public_id });
    console.log("Uploaded", name);
  }
  return photos;
}

const loose = await upload(folder);
const outside = await upload(join(folder, "outside"));
const inside = await upload(join(folder, "inside"));
// apartment block exteriors: only ever shown on flats and penthouses
const building = await upload(join(folder, "building"));
const all = [...loose, ...outside, ...inside];
if (all.length === 0) throw new Error("No JPG, PNG or WebP photos found in that folder");
const outsides = outside.length ? outside : all;
const insides = inside.length ? inside : all;

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
const owner = await db.query("SELECT id FROM users WHERE lower(email) = $1", [email]);
if (!owner.rows[0]) throw new Error("No user with that email");
const ownerId = owner.rows[0].id;

let added = 0;
for (const [index, home] of homes.entries()) {
  const [name, type, listing, price, city, area, beds, baths, sqft, description] = home;
  const title = `${name} (Demo)`;
  // spread the pins around the city centre
  const lat = cities[city][0] + ((index * 7) % 11 - 5) * 0.004;
  const lng = cities[city][1] + ((index * 5) % 9 - 4) * 0.004;

  const existing = await db.query(
    "SELECT id FROM properties WHERE title = $1 AND owner_id = $2 LIMIT 1",
    [title, ownerId],
  );
  let id: string = existing.rows[0]?.id;
  if (id) {
    await db.query("UPDATE properties SET property_type = $1, address = $2 WHERE id = $3", [type, area, id]);
  } else {
    const result = await db.query(
      `INSERT INTO properties (owner_id, title, property_type, listing_type, price, city,
         address, bedrooms, bathrooms, area_sqft, latitude, longitude, description, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'approved')
       RETURNING id`,
      [ownerId, title, type, listing, price, city, area, beds, baths, sqft, lat, lng, description],
    );
    id = result.rows[0].id;
    added++;
  }

  const has = await db.query(
    "SELECT 1 FROM property_images WHERE property_id = $1 AND public_id LIKE 'homivo/demo/%'",
    [id],
  );
  if (has.rowCount) continue;
  // replace any test pictures on the demo homes
  await db.query("DELETE FROM property_images WHERE property_id = $1", [id]);
  // houses lead with an outside shot, flats with an inside one
  const cover = type === "house" ? outsides[index % outsides.length] : insides[index % insides.length];
  const extra = [1, 2].map((step) => insides[(index + step * 3) % insides.length]);
  const block = type !== "house" && building.length ? [building[index % building.length]] : [];
  for (const photo of new Set([cover, ...extra, ...block])) {
    await db.query(
      `INSERT INTO property_images (property_id, url, public_id, created_at)
       VALUES ($1, $2, $3, clock_timestamp())`,
      [id, photo.url, photo.publicId],
    );
  }
}
console.log(`Added ${added} new homes (${homes.length} demo homes in total)`);
await db.end();
