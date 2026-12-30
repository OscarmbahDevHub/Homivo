import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { api, useAuth } from "../auth.tsx";
import "./dashboard.css";

type Listing = { id: string; title: string; price: string; city: string; status: string };
type Pending = Listing & { owner: string; description: string; tour_url: string | null; photos: string[] };
type AgentRequest = { id: string; name: string; email: string };

const numbers = ["price", "bedrooms", "bathrooms", "areaSqft", "latitude", "longitude"];

export default function Dashboard() {
  const { user } = useAuth();
  const [mine, setMine] = useState<Listing[]>([]);
  const [requests, setRequests] = useState<AgentRequest[]>([]);
  const [pending, setPending] = useState<Pending[]>([]);
  const [message, setMessage] = useState("");

  const isAdmin = user?.role === "admin";
  const canList = isAdmin || user?.role === "agent";

  const load = useCallback(async () => {
    try {
      if (canList) setMine((await api("/api/properties/mine")).properties);
      if (isAdmin) {
        setRequests((await api("/api/agent-requests")).requests);
        setPending((await api("/api/admin/properties/pending")).properties);
      }
    } catch (err) {
      setMessage((err as Error).message);
    }
  }, [canList, isAdmin]);

  useEffect(() => {
    load();
  }, [load]);

  // every button uses this: do the action, show a message, reload the lists
  async function run(action: () => Promise<unknown>, success: string) {
    setMessage("Working...");
    try {
      await action();
      setMessage(success);
      await load();
      return true;
    } catch (err) {
      setMessage((err as Error).message);
      return false;
    }
  }

  async function createListing(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const body: Record<string, string | number> = {};
    for (const [key, value] of new FormData(form)) {
      if (typeof value !== "string" || !value.trim()) continue;
      body[key] = numbers.includes(key) ? Number(value) : value.trim();
    }
    if (await run(() => api("/api/properties", "POST", body), "Listing sent for approval.")) form.reset();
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
      {message && <p aria-live="polite">{message}</p>}

      {user.role === "buyer" && (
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
                <label>
                  Add photo{" "}
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => { upload(home.id, e.target.files?.[0]); e.target.value = ""; }} />
                </label>
                <button onClick={() => { if (confirm("Delete this listing?")) run(() => api(`/api/properties/${home.id}`, "DELETE"), "Listing deleted."); }}>
                  Delete
                </button>
              </div>
            </div>
          ))}

          <h2>New listing</h2>
          <form className="stack form" onSubmit={createListing}>
            <input name="title" placeholder="Title" aria-label="Title" required minLength={5} />
            <select name="listingType" aria-label="Sale or rent">
              <option value="sale">For sale</option>
              <option value="rent">For rent</option>
            </select>
            <input name="price" type="number" min="1" placeholder="Price (USD)" aria-label="Price" required />
            <input name="city" placeholder="City" aria-label="City" required minLength={2} />
            <input name="address" placeholder="Address" aria-label="Address" />
            <textarea name="description" placeholder="Description (parking, pets, features)" aria-label="Description" rows={4} />
            <input name="bedrooms" type="number" min="0" placeholder="Bedrooms" aria-label="Bedrooms" />
            <input name="bathrooms" type="number" min="0" step="0.5" placeholder="Bathrooms" aria-label="Bathrooms" />
            <input name="areaSqft" type="number" min="1" placeholder="Size (sq ft)" aria-label="Size in square feet" />
            <input name="latitude" type="number" step="any" placeholder="Latitude (optional)" aria-label="Latitude" />
            <input name="longitude" type="number" step="any" placeholder="Longitude (optional)" aria-label="Longitude" />
            <input name="tourUrl" type="url" placeholder="Tour link (Matterport, Kuula, YouTube)" aria-label="Tour link" />
            <button>Create listing</button>
          </form>
        </>
      )}
    </main>
  );
}