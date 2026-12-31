import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

type User = { id: string; name: string; email: string; role: string };

// the access token lives in memory only, never in localStorage
let token = "";
let refreshing: Promise<User | null> | null = null;

// the cookie gets us a new token; only one refresh may run at a time
function refresh() {
  refreshing ??= fetch("/api/auth/refresh", { method: "POST" })
    .then(async (res) => {
      if (!res.ok) return null;
      const data = await res.json();
      token = data.accessToken;
      return data.user as User;
    })
    .catch(() => null)
    .finally(() => (refreshing = null));
  return refreshing;
}

// use this for any request that needs login
export async function api(path: string, method = "GET", body?: object) {
  const isFile = body instanceof FormData; // photo uploads
  const send = () =>
    fetch(path, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body && !isFile && { "Content-Type": "application/json" }),
      },
      body: isFile ? body : body && JSON.stringify(body),
    });
  let res = await send();
  if (res.status === 401 && (await refresh())) res = await send();
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error ?? "Something went wrong. Please try again later.");
  return data;
}

type Auth = {
  user: User | null | undefined; // undefined means "still checking"
  signIn: (path: "login" | "register", body: object) => Promise<void>;
  signOut: () => Promise<void>;
  tryDemo: (role: "buyer" | "agent") => Promise<void>;
};

const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);

  useEffect(() => {
    refresh().then(setUser);
  }, []);

  async function signIn(path: "login" | "register", body: object) {
    const data = await api(`/api/auth/${path}`, "POST", body);
    token = data.accessToken;
    setUser(data.user);
  }

  async function tryDemo(role: "buyer" | "agent") {
    const data = await api("/api/auth/demo", "POST", { role });
    token = data.accessToken;
    setUser(data.user);
  }

  async function signOut() {
    await api("/api/auth/logout", "POST");
    token = "";
    setUser(null);
  }

  return <AuthContext value={{ user, signIn, signOut, tryDemo }}>{children}</AuthContext>;
}

export function useAuth() {
  return useContext(AuthContext)!;
}