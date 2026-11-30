"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";

function safeNext(next: string | null): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return "/";
  return next;
}

export default function LoginForm({
  oidcEnabled,
  oidcName,
  allowSignup,
  next,
}: {
  oidcEnabled: boolean;
  oidcName: string;
  allowSignup: boolean;
  next: string | null;
}) {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [oidcBusy, setOidcBusy] = useState(false);
  const target = safeNext(next);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await signIn("credentials", {
        username,
        password,
        redirect: false,
        redirectTo: target,
      });
      if (!result || result.error) {
        setError("Incorrect username or password.");
        return;
      }
      router.replace(target);
      router.refresh();
    } catch {
      setError("Could not sign in. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-card">
      <form onSubmit={submit}>
        <div className="field">
          <label htmlFor="login-username">Username</label>
          <input
            id="login-username"
            type="text"
            autoComplete="username"
            autoFocus
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            required
          />
        </div>
        <div className="field">
          <label htmlFor="login-password">Password</label>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </div>
        {error && <p className="error-text">{error}</p>}
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>

      {oidcEnabled && (
        <>
          <div className="login-divider">or</div>
          <button
            type="button"
            className="btn"
            disabled={oidcBusy}
            onClick={() => {
              setOidcBusy(true);
              void signIn("oidc", { redirectTo: target });
            }}
          >
            {oidcBusy ? "Redirecting…" : `Continue with ${oidcName}`}
          </button>
        </>
      )}

      {allowSignup && (
        <p className="login-alt">
          No account yet? <Link href="/signup">Create one</Link>
        </p>
      )}
    </div>
  );
}
