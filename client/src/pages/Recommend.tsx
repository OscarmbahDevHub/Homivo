import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { api, useAuth } from "../auth.tsx";
import DemoButtons from "../components/DemoButtons.tsx";

type Match = {
  reason: string | null;
  property: {
    id: string;
    title: string;
    listing_type: "sale" | "rent";
    price: string;
    city: string;
    image: string | null;
  };
};

export default function Recommend() {
  const { user } = useAuth();
  const [matches, setMatches] = useState<Match[] | null>(null);
  const [usedAi, setUsedAi] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function find(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body: Record<string, string | number> = {};
    // only send what was filled in; price and bedrooms must be numbers
    for (const [key, value] of new FormData(event.currentTarget)) {
      if (typeof value !== "string" || !value.trim()) continue;
      body[key] = key === "maxPrice" || key === "bedrooms" ? Number(value) : value.trim();
    }
    setBusy(true);
    setError("");
    setMatches(null);
    try {
      const data = await api("/api/ai/recommend", "POST", body);
      setMatches(data.recommendations);
      setUsedAi(data.usedAi);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (user === undefined) return <main><p>Loading...</p></main>;

  return (
    <main>
      <h1>Find your match with AI</h1>
      {!user ? (
        <>
          <p><Link to="/login">Log in</Link> or use a demo account.</p>
          <DemoButtons stay />
        </>
      ) : (
        <>
          <form className="stack form" onSubmit={find}>
            <select name="listingType" aria-label="Sale or rent">
              <option value="rent">For rent</option>
              <option value="sale">For sale</option>
            </select>
            <input name="maxPrice" type="number" min="1" required placeholder="Budget: max price (USD)" aria-label="Maximum price" />
            <input name="city" placeholder="City (optional)" aria-label="City" minLength={2} />
            <select name="propertyType" aria-label="Property type">
              <option value="">Any type</option>
              <option value="apartment">Apartment</option>
              <option value="penthouse">Penthouse</option>
              <option value="house">House</option>
            </select>
            <input name="bedrooms" type="number" min="0" placeholder="Min bedrooms (optional)" aria-label="Minimum bedrooms" />
            <textarea name="preferences" rows={3} maxLength={300} placeholder="What matters to you? e.g. parking, a cat, a quiet street" aria-label="Preferences" />
            <button disabled={busy}>{busy ? "Thinking..." : "Recommend homes"}</button>
          </form>
          {error && <p role="alert">{error}</p>}
          {matches?.length === 0 && <p>No homes fit. Try a higher budget or fewer filters.</p>}
          {matches && matches.length > 0 && !usedAi && <p>The AI is busy, so these are matches without explanations.</p>}
          <div className="grid">
            {matches?.map(({ property, reason }) => (
              <Link className="card" key={property.id} to={`/homes/${property.id}`}>
                {property.image ? <img src={property.image} alt={property.title} /> : <div className="no-photo">No photo yet</div>}
                <div className="card-body">
                  <h2>{property.title}</h2>
                  <p className="price">
                    ${Number(property.price).toLocaleString("en-US")}
                    {property.listing_type === "rent" && " / month"}
                  </p>
                  <p>{property.city}</p>
                  {reason && <p>{reason}</p>}
                </div>
              </Link>
            ))}
          </div>
        </>
      )}
    </main>
  );
}
