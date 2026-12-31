import { useState } from "react";
import { useNavigate } from "react-router";
import { useAuth } from "../auth.tsx";

// one click into the app, no sign-up needed
export default function DemoButtons({ stay = false }) {
  const { tryDemo } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function start(role: "buyer" | "agent") {
    setBusy(true);
    setError("");
    try {
      await tryDemo(role);
      if (!stay) navigate(role === "buyer" ? "/recommend" : "/dashboard");
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="demo">
      <strong>Try it without signing up:</strong>
      <button disabled={busy} onClick={() => start("buyer")}>Try as buyer</button>
      <button disabled={busy} onClick={() => start("agent")}>Try as agent</button>
      {busy && <span>Starting... the free server can take a minute to wake.</span>}
      {error && <span role="alert">{error}</span>}
    </div>
  );
}
