import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { useAuth } from "./auth.tsx";
import DemoButtons from "./components/DemoButtons.tsx";

type Property = {
  id: string;
  title: string;
  listing_type: "sale" | "rent";
  property_type: "apartment" | "penthouse" | "house";
  price: string;
  city: string;
  bedrooms: number;
  bathrooms: string;
  images: { id: string; url: string }[];
};

type Results = {
  properties: Property[];
  total: number;
  page: number;
  pages: number;
};

const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

export default function App() {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [results, setResults] = useState<Results | null>(null);
  const [error, setError] = useState("");
  const { user } = useAuth();

  // runs again whenever the filters or page change
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams(query);
    params.set("page", String(page));

    async function load() {
      setError("");
      setResults(null);
      try {
        const res = await fetch(`/api/properties?${params}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error();
        setResults(await res.json());
      } catch {
        if (!controller.signal.aborted) setError("Could not load homes. Please try again.");
      }
    }
    load();
    return () => controller.abort();
  }, [query, page]);

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    // only send the filters that were filled in
    for (const [key, value] of new FormData(event.currentTarget)) {
      if (typeof value === "string" && value.trim()) params.set(key, value.trim());
    }
    setPage(1);
    setQuery(params.toString());
  }

  return (
    <>
      <header className="hero">
        <strong className="logo">Homivo</strong>
        <h1>Find a place that feels like home</h1>
        <form className="filters" onSubmit={search}>
          <input name="city" placeholder="City" aria-label="City" />
          <select name="listingType" aria-label="Sale or rent">
            <option value="">Sale or rent</option>
            <option value="sale">For sale</option>
            <option value="rent">For rent</option>
          </select>
          <select name="propertyType" aria-label="Property type">
            <option value="">Any type</option>
            <option value="apartment">Apartment</option>
            <option value="penthouse">Penthouse</option>
            <option value="house">House</option>
          </select>
          <input name="maxPrice" type="number" min="0" placeholder="Max price" aria-label="Max price" />
          <input name="bedrooms" type="number" min="0" placeholder="Min beds" aria-label="Minimum bedrooms" />
          <select name="sort" aria-label="Sort by">
            <option value="newest">Newest</option>
            <option value="price_asc">Price: low to high</option>
            <option value="price_desc">Price: high to low</option>
          </select>
          <button type="submit">Search</button>
        </form>
      </header>

      <main>
        {user === null && <DemoButtons />}
        {error && <p role="alert">{error}</p>}
        {!error && !results && <p>Loading homes...</p>}
        {results && <p>{results.total} {results.total === 1 ? "home" : "homes"} found</p>}

        <div className="grid">
          {results?.properties.map((home) => (
            <Link className="card" key={home.id} to={`/homes/${home.id}`}>
              {home.images[0] ? (
                <img src={home.images[0].url} alt={home.title} />
              ) : (
                <div className="no-photo">No photo yet</div>
              )}
              <div className="card-body">
                <span className="tag">{home.property_type} for {home.listing_type}</span>
                <h2>{home.title}</h2>
                <p className="price">
                  {money.format(Number(home.price))}
                  {home.listing_type === "rent" && " / month"}
                </p>
                <p>
                  {home.city}
                  {home.bedrooms > 0 && ` · ${home.bedrooms} beds`}
                  {Number(home.bathrooms) > 0 && ` · ${Number(home.bathrooms)} baths`}
                </p>
              </div>
            </Link>
          ))}
        </div>

        {results && results.pages > 1 && (
          <nav className="pages">
            <button disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
            <span>Page {page} of {results.pages}</span>
            <button disabled={page >= results.pages} onClick={() => setPage(page + 1)}>Next</button>
          </nav>
        )}
      </main>
    </>
  );
}