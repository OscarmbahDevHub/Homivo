import { Link } from "react-router";
import { useAuth } from "../auth.tsx";

export default function Nav() {
  const { user, signOut } = useAuth();
  return (
    <nav className="nav">
      <Link to="/" className="brand">Homivo</Link>
      <Link to="/map">Map</Link>
      <Link to="/recommend">AI match</Link>
      <Link to="/saved">Saved homes</Link>
      {user && <Link to="/dashboard">Dashboard</Link>}
      {user && (
        <button className="link" onClick={() => signOut().catch(() => {})}>
          Log out ({user.name})
        </button>
      )}
      {user === null && <Link to="/login">Log in</Link>}
    </nav>
  );
}