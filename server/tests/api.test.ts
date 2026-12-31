import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// use the test database, never your main one
process.loadEnvFile(".env.test");
const { app } = await import("../src/app.js");
const { db } = await import("../src/db/pool.js");

const password = "password123";
const listing = { title: "Test flat", listingType: "rent", price: 1500, city: "Austin" };
const cleanUp = () => db.query("DELETE FROM users WHERE email LIKE '%@testrun.test'");
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

async function createUser(name: string, role: string) {
  const res = await request(app)
    .post("/api/auth/register")
    .send({ name, email: `${name}@testrun.test`, password });
  await db.query("UPDATE users SET role = $1 WHERE id = $2", [role, res.body.user.id]);
  return res.body.accessToken as string;
}

describe("permissions", () => {
  let buyer: string;
  let agentA: string;
  let agentB: string;
  let propertyId: string;

  beforeAll(async () => {
    await cleanUp();
    buyer = await createUser("buyer", "buyer");
    agentA = await createUser("agenta", "agent");
    agentB = await createUser("agentb", "agent");
    const res = await request(app).post("/api/properties").set(bearer(agentA)).send(listing);
    propertyId = res.body.property.id;
  }, 30_000);

  afterAll(async () => {
    await cleanUp();
    await db.end();
  });

  it("keeps demo accounts limited", async () => {
    const admin = await request(app).post("/api/auth/demo").send({ role: "admin" });
    expect(admin.status).toBe(400);
    const demo = await request(app).post("/api/auth/demo").send({ role: "agent" });
    expect(demo.body.user.role).toBe("agent");
    const res = await request(app)
      .delete(`/api/properties/${propertyId}`)
      .set(bearer(demo.body.accessToken));
    expect(res.status).toBe(403);
  });

  it("never registers an admin", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ name: "Sneaky", email: "sneaky@testrun.test", password, role: "admin" });
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe("buyer");
  });

  it("stops visitors who are not logged in", async () => {
    const res = await request(app).post("/api/properties").send(listing);
    expect(res.status).toBe(401);
  });

  it("stops a buyer creating a listing", async () => {
    const res = await request(app).post("/api/properties").set(bearer(buyer)).send(listing);
    expect(res.status).toBe(403);
  });

  it("stops another agent editing a listing", async () => {
    const res = await request(app)
      .patch(`/api/properties/${propertyId}`)
      .set(bearer(agentB))
      .send({ price: 1 });
    expect(res.status).toBe(404);
  });

  it("stops another agent deleting a listing", async () => {
    const res = await request(app).delete(`/api/properties/${propertyId}`).set(bearer(agentB));
    expect(res.status).toBe(404);
  });

  it("lets the owner edit, and sends it back to pending", async () => {
    const res = await request(app)
      .patch(`/api/properties/${propertyId}`)
      .set(bearer(agentA))
      .send({ price: 1600, status: "approved" });
    expect(res.status).toBe(200);
    expect(res.body.property.status).toBe("pending");
  });
});