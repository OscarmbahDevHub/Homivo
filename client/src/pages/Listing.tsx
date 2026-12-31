import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";

type Home = {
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
  tour_url: string | null;
  images: { id: string; url: string }[];
};

const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

// YouTube only allows its "embed" address inside another page
function embedUrl(link: string) {
  const url = new URL(link);
  const video = url.searchParams.get("v");
  return url.hostname === "www.youtube.com" && video
    ? `https://www.youtube.com/embed/${encodeURIComponent(video)}`
    : link;
}

export default function Listing() {
  const { id } = useParams(); // the id in the address bar
  const [home, setHome] = useState<Home | null>(null);
  const [error, setError] = useState("");
  const [photo, setPhoto] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const res = await fetch(`/api/properties/${id}`, { signal: controller.signal });
        if (!res.ok) throw new Error();
        setHome((await res.json()).property);
      } catch {
        if (!controller.signal.aborted) setError("We could not find that home.");
      }
    }
    load();
    return () => controller.abort();
  }, [id]);

  return (
    <main>
      <Link to="/">← Back to homes</Link>
      {error && <p role="alert">{error}</p>}
      {!error && !home && <p>Loading...</p>}

      {home && (
        <>
          <h1>{home.title}</h1>
          <p>{[home.address, home.city].filter(Boolean).join(", ")}</p>

          {home.images.length > 0 && (
            <>
              <img className="main-photo" src={home.images[photo].url} alt={home.title} />
              {home.images.length > 1 && (
                <div className="thumbs">
                  {home.images.map((image, index) => (
                    <button key={image.id} onClick={() => setPhoto(index)} aria-label={`Photo ${index + 1}`}>
                      <img src={image.url} alt="" />
                    </button>
                  ))}
                </div>
              )}
            </>
          )}

          <p className="big-price">
            {money.format(Number(home.price))}
            {home.listing_type === "rent" && " / month"}
          </p>
          <ul className="facts">
            <li>For {home.listing_type}</li>
            <li style={{ textTransform: "capitalize" }}>{home.property_type}</li>
            {home.bedrooms > 0 && <li>{home.bedrooms} beds</li>}
            {Number(home.bathrooms) > 0 && <li>{Number(home.bathrooms)} baths</li>}
            {home.area_sqft && <li>{home.area_sqft.toLocaleString("en-US")} sq ft</li>}
          </ul>
          <p>{home.description || "No description yet."}</p>

          {home.tour_url && (
            <>
              <h2>Virtual tour</h2>
              <iframe
                className="tour"
                src={embedUrl(home.tour_url)}
                title="Virtual tour"
                sandbox="allow-scripts allow-same-origin allow-presentation"
                allowFullScreen
              />
            </>
          )}
        </>
      )}
    </main>
  );
}