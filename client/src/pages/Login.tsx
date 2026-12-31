import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { useAuth } from "../auth.tsx";
import DemoButtons from "../components/DemoButtons.tsx";

export default function Login() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [isNew, setIsNew] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError("");
    try {
      await signIn(isNew ? "register" : "login", fields);
      navigate("/");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="narrow">
      <h1>{isNew ? "Create your account" : "Welcome back"}</h1>
      <DemoButtons />
      <form className="stack" onSubmit={submit}>
        {isNew && <input name="name" placeholder="Your name" aria-label="Your name" required minLength={2} />}
        <input name="email" type="email" placeholder="Email" aria-label="Email" required />
        <input name="password" type="password" placeholder="Password" aria-label="Password" required minLength={8} />
        {error && <p role="alert">{error}</p>}
        <button disabled={busy}>{busy ? "Please wait..." : isNew ? "Sign up" : "Log in"}</button>
      </form>
      <button className="link" onClick={() => setIsNew(!isNew)}>
        {isNew ? "I already have an account" : "Create an account"}
      </button>
    </main>
  );
}