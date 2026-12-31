import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { api, useAuth } from "../auth.tsx";
import "./dashboard.css";

type Listing = {
  id: string;
  title: string;
  listing_type: "sale" | "rent";
  property_type: "apartment" | "penthouse" | "house";
  price: string;
  city: string;
  address: string;
  description: string;
  bedrooms: number;
  bathrooms: string;
  area_sqft: number | null;
  latitude: number | null;
  longitude: number | null;
  tour_url: string | null;
  status: string;
};
type Pending = {
  id: string;
  title: string;
  price: string;
  city: string;
  owner: string;
  description: string;
  tour_url: string | null;
  photos: string[];
};
type AgentRequest = { id: string; name: string; email: string };

const numbers = ["price", "bedrooms", "bathrooms", "areaSqft", "latitude", "longitude"];

export default function Dashboard() {
  const { user } = useAuth();
  const [mine, setMine] = useState<Listing[]>([]);
  const [requests, setRequests] = useState<AgentRequest[]>([]);
  const [pending, setPending] = useState<Pending[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false); // stops double clicks
  const [editing, setEditing] = useState<Listing | null>(null);

  const isAdmin = user?.role === "admin";
  const canList = isAdmin || user?.role === "agent";
  const demo = Boolean(user?.email.endsWith("@homivo.demo"));

  const load = useCallback(async () => {
    try {
      // run the requests at the same time, not one after another
      const [own, agentRequests, waiting] = await Promise.all([
        canList ? api("/api/properties/mine") : null,
        isAdmin ? api("/api/agent-requests") : null,
        isAdmin ? api("/api/admin/properties/pending") : null,
      ]);
      if (own) setMine(own.properties);
      if (agentRequests) setRequests(agentRequests.requests);
      if (waiting) setPending(waiting.properties);
    } catch (err) {
      setMessage((err as Error).message);
    }
  }, [canList, isAdmin]);

  useEffect(() => {
    load();
  }, [load]);

  // every button uses this: do the action, show a message, reload the lists
  async function run(action: () => Promise<unknown>, success: string) {
    setBusy(true);
    setMessage("Working...");
    try {
      await action();
      await load();
      setMessage(success);
      return true;
    } catch (err) {
      setMessage((err as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  // one form handles both "new" and "edit"
  async function saveListing(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const body: Record<string, string | number> = {};
    for (const [key, value] of new FormData(form)) {
      if (typeof value !== "string") continue;
      // when editing, an empty address or description means "clear it"
      const mayClear = editing && (key === "address" || key === "description");
      if (!value.trim() && !mayClear) continue;
      body[key] = numbers.includes(key) ? Number(value) : value.trim();
    }
    const ok = await run(
      () =>
        editing
          ? api(`/api/properties/${editing.id}`, "PATCH", body)
          : api("/api/properties", "POST", body),
      editing ? "Changes saved." : "Listing created. It needs approval.",
    );
    if (ok) {
      form.reset();
      setEditing(null);
    }
  }

  function upload(id: string, file: File | undefined) {
    if (!file) return;
    const data = new FormData();
    data.set("photo", file);
    run(() => api(`/api/properties/${id}/images`, "POST", data), "Photo uploaded.");
  }

  if (user === undefined) return <main><p>Loading...</p></main>;
  if (!user) return <main><p><Link to="/login">Log in</Link> to see your dashboard.</p></main>;

  return (
    <main>
      <h1>Dashboard</h1>
      <p>You are signed in as <strong>{user.role}</strong>.</p>
      <p aria-live="polite" style={{ position: "sticky", top: 0, background: "#f5f4ef", fontWeight: 700 }}>
        {message}
      </p>
      <fieldset disabled={busy} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>

      {demo && <p>Demo account: deleting listings and uploading photos are turned off.</p>}

      {user.role === "buyer" && !demo && (
        <>
          <p>Want to list properties? Ask to become an agent. After approval, refresh this page.</p>
          <button onClick={() => run(() => api("/api/agent-requests", "POST"), "Request sent.")}>
            Request agent access
          </button>
        </>
      )}

      {isAdmin && (
        <>
          <h2>Agent requests ({requests.length})</h2>
          {requests.map((r) => (
            <div className="row" key={r.id}>
              <span>{r.name} ({r.email})</span>
              {["approved", "rejected"].map((status) => (
                <button key={status} onClick={() => run(() => api(`/api/agent-requests/${r.id}`, "PATCH", { status }), `Request ${status}.`)}>
                  {status === "approved" ? "Approve" : "Reject"}
                </button>
              ))}
            </div>
          ))}

          <h2>Listings to review ({pending.length})</h2>
          {pending.map((p) => (
            <div className="panel" key={p.id}>
              <h3>{p.title}</h3>
              <p>${Number(p.price).toLocaleString("en-US")} in {p.city}, by {p.owner}</p>
              <p>{p.description}</p>
              {p.tour_url && <p><a href={p.tour_url} target="_blank" rel="noreferrer">Open virtual tour</a></p>}
              <div className="row">
                {p.photos.map((url) => <img className="thumb" key={url} src={url} alt="" />)}
              </div>
              <div className="row">
                {["approved", "rejected"].map((status) => (
                  <button key={status} onClick={() => run(() => api(`/api/properties/${p.id}`, "PATCH", { status }), `Listing ${status}.`)}>
                    {status === "approved" ? "Approve" : "Reject"}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </>
      )}

      {canList && (
        <>
          <h2>My listings</h2>
          {mine.map((home) => (
            <div className="panel" key={home.id}>
              <strong>{home.title}</strong>
              <p>${Number(home.price).toLocaleString("en-US")} in {home.city}. Status: {home.status}</p>
              <div className="row">
                {!demo && (
                  <label>
                    Add photo{" "}
                    <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => { upload(home.id, e.target.files?.[0]); e.target.value = ""; }} />
                  </label>
                )}
                <button onClick={() => { setEditing(home); setTimeout(() => document.getElementById("listing-form")?.scrollIntoView(), 0); }}>
                  Edit
                </button>
                {!demo && (
                  <button onClick={() => { if (confirm("Delete this listing?")) run(() => api(`/api/properties/${home.id}`, "DELETE"), "Listing deleted."); }}>
                    Delete
                  </button>
                )}
              </div>
            </div>
          ))}

          <h2 id="listing-form">{editing ? `Edit: ${editing.title}` : "New listing"}</h2>
          <form key={editing?.id ?? "new"} className="stack form" onSubmit={saveListing}>
            <input name="title" placeholder="Title" aria-label="Title" required minLength={5} defaultValue={editing?.title} />
            <select name="listingType" aria-label="Sale or rent" defaultValue={editing?.listing_type}>
              <option value="sale">For sale</option>
              <option value="rent">For rent</option>
            </select>
            <select name="propertyType" aria-label="Property type" defaultValue={editing?.property_type ?? "house"}>
              <option value="apartment">Apartment</option>
              <option value="penthouse">Penthouse</option>
              <option value="house">House</option>
            </select>
            <input name="price" type="number" min="1" step="any" placeholder="Price (USD)" aria-label="Price" required defaultValue={editing?.price} />
            <input name="city" placeholder="City" aria-label="City" required minLength={2} defaultValue={editing?.city} />
            <input name="address" placeholder="Address" aria-label="Address" defaultValue={editing?.address} />
            <textarea name="description" placeholder="Description (parking, pets, features)" aria-label="Description" rows={4} defaultValue={editing?.description} />
            <input name="bedrooms" type="number" min="0" placeholder="Bedrooms" aria-label="Bedrooms" defaultValue={editing?.bedrooms} />
            <input name="bathrooms" type="number" min="0" step="0.5" placeholder="Bathrooms" aria-label="Bathrooms" defaultValue={editing?.bathrooms} />
            <input name="areaSqft" type="number" min="1" placeholder="Size (sq ft)" aria-label="Size in square feet" defaultValue={editing?.area_sqft ?? ""} />
            <input name="latitude" type="number" step="any" placeholder="Latitude (optional)" aria-label="Latitude" defaultValue={editing?.latitude ?? ""} />
            <input name="longitude" type="number" step="any" placeholder="Longitude (optional)" aria-label="Longitude" defaultValue={editing?.longitude ?? ""} />
            <input name="tourUrl" type="url" placeholder="Tour link (Matterport, Kuula, YouTube)" aria-label="Tour link" defaultValue={editing?.tour_url ?? ""} />
            <button>{editing ? "Save changes" : "Create listing"}</button>
            {editing && <button type="button" onClick={() => setEditing(null)}>Cancel</button>}
          </form>
        </>
      )}
      </fieldset>
    </main>
  );
}