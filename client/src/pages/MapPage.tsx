import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";

type Home = {
  id: string;
  title: string;
  price: string;
  latitude: number | null;
  longitude: number | null;
};

const clamp = (value: number, max: number) => Math.min(max, Math.max(-max, value));

export default function MapPage() {
  const box = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const [status, setStatus] = useState("Loading map...");

  useEffect(() => {
    const map = L.map(box.current!).setView([39.5, -98.35], 4); // the whole US
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    const pins = L.layerGroup().addTo(map);
    let controller = new AbortController();

    // ask the API for homes inside the area we can see
    async function load() {
      controller.abort();
      controller = new AbortController();
      const bounds = map.getBounds();
      const params = new URLSearchParams({
        north: String(clamp(bounds.getNorth(), 90)),
        south: String(clamp(bounds.getSouth(), 90)),
        east: String(clamp(bounds.getEast(), 180)),
        west: String(clamp(bounds.getWest(), 180)),
        limit: "50",
      });
      try {
        const res = await fetch(`/api/properties?${params}`, { signal: controller.signal });
        if (!res.ok) throw new Error();
        const data: { properties: Home[]; total: number } = await res.json();
        pins.clearLayers();
        for (const home of data.properties) {
          if (home.latitude === null || home.longitude === null) continue;
          // textContent, not HTML, so a listing title can never run code
          const popup = document.createElement("button");
          popup.textContent = `${home.title}: $${Number(home.price).toLocaleString("en-US")}`;
          popup.onclick = () => navigate(`/homes/${home.id}`);
          L.circleMarker([home.latitude, home.longitude], {
            radius: 10,
            color: "#0f6e56",
            fillOpacity: 0.8,
          })
            .bindPopup(popup, { autoPan: false })
            .addTo(pins);
        }
        setStatus(`${data.total} ${data.total === 1 ? "home" : "homes"} in this area`);
      } catch {
        if (!controller.signal.aborted) setStatus("Could not load homes.");
      }
    }

    map.on("moveend", load);
    load();
    return () => {
      controller.abort();
      map.remove();
    };
  }, [navigate]);

  return (
    <main>
      <h1>Map</h1>
      <p aria-live="polite">{status}</p>
      <div ref={box} style={{ height: "70vh", borderRadius: 16 }} />
    </main>
  );
}