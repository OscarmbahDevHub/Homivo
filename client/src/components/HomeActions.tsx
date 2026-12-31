import { useEffect, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router";
import { api, useAuth } from "../auth.tsx";
import DemoButtons from "./DemoButtons.tsx";

export default function HomeActions() {
  const { id } = useParams();
  const { user } = useAuth();
  const [saved, setSaved] = useState(false);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // is this home already saved?
  useEffect(() => {
    if (!user) return;
    api("/api/saved")
      .then((data) => setSaved(data.properties.some((home: { id: string }) => home.id === id)))
      .catch(() => {});
  }, [user, id]);

  async function toggleSave() {
    setError("");
    try {
      await api(`/api/saved/${id}`, saved ? "DELETE" : "PUT");
      setSaved(!saved);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function ask(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setAnswer("");
    try {
      const data = await api(`/api/ai/properties/${id}/ask`, "POST", { question });
      setAnswer(data.answer);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (user === undefined) return null;

  return (
    <section className="actions">
      {!user ? (
        <>
          <p><Link to="/login">Log in</Link> to save this home and ask the AI assistant.</p>
          <DemoButtons stay />
        </>
      ) : (
        <>
          <button onClick={toggleSave}>{saved ? "Remove from saved" : "Save home"}</button>
          <h2>Ask about this home</h2>
          <form className="ask" onSubmit={ask}>
            <input
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="Does it have parking?"
              aria-label="Your question"
              required
              minLength={3}
              maxLength={300}
            />
            <button disabled={busy}>{busy ? "Thinking..." : "Ask"}</button>
          </form>
          {answer && <p className="answer" aria-live="polite">{answer}</p>}
          {error && <p role="alert">{error}</p>}
        </>
      )}
    </section>
  );
}