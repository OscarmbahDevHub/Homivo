import { useEffect, useState } from "react";
import { Link } from "react-router";
import { api, useAuth } from "../auth.tsx";

type Home = { id: string; title: string; price: string; city: string };

export default function Saved() {
  const { user } = useAuth();
  const [homes, setHomes] = useState<Home[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) return;
    api("/api/saved")
      .then((data) => setHomes(data.properties))
      .catch((err: Error) => setError(err.message));
  }, [user]);

  return (
    <main>
      <h1>Saved homes</h1>
      {user === null && <p><Link to="/login">Log in</Link> to see your saved homes.</p>}
      {error && <p role="alert">{error}</p>}
      {user && homes?.length === 0 && <p>You have not saved any homes yet.</p>}
      <div className="grid">
        {user && homes?.map((home) => (
          <Link className="card" key={home.id} to={`/homes/${home.id}`}>
            <div className="card-body">
              <h2>{home.title}</h2>
              <p className="price">${Number(home.price).toLocaleString("en-US")}</p>
              <p>{home.city}</p>
            </div>
          </Link>
        ))}
      </div>
    </main>
  );
}