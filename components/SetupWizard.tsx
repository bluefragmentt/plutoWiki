"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { ColorField, ImageField } from "./FormFields";

export default function SetupWizard({
  defaultSiteName,
  defaultAccent,
  defaultLink,
  requiresToken,
}: {
  defaultSiteName: string;
  defaultAccent: string;
  defaultLink: string;
  requiresToken: boolean;
}) {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [siteName, setSiteName] = useState(defaultSiteName);
  const [header, setHeader] = useState("");
  const [icon, setIcon] = useState("");
  const [accent, setAccent] = useState(defaultAccent);
  const [link, setLink] = useState(defaultLink);
  const [publicAccess, setPublicAccess] = useState(false);
  const [allowSignup, setAllowSignup] = useState(false);
  const [setupToken, setSetupToken] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function continueToBranding(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    if (!/^[a-zA-Z0-9._-]{3,32}$/.test(username.trim())) {
      setError("Username must be 3-32 characters (letters, numbers, . _ -)");
      return;
    }
    if (password.length < 8) {
      setError("Use at least 8 characters for the password.");
      return;
    }
    if (password !== confirm) {
      setError("The passwords do not match.");
      return;
    }
    setStep(2);
  }

  async function finish(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/setup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          username: username.trim(),
          password,
          name: displayName.trim(),
          siteName: siteName.trim(),
          icon,
          header,
          accent,
          link,
          publicAccess,
          allowSignup,
          setupToken,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Could not finish setup");
        return;
      }
      const result = await signIn("credentials", {
        username: username.trim(),
        password,
        redirect: false,
        redirectTo: "/",
      });
      if (!result || result.error) {
        router.replace("/login");
        return;
      }
      router.replace("/");
      router.refresh();
    } catch {
      setError("Could not finish setup");
    } finally {
      setBusy(false);
    }
  }

  const previewName = siteName.trim() || defaultSiteName;

  return (
    <div className="setup-page">
      <div className="setup-card">
        <div className="setup-brand">
          {header ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="login-header" src={header} alt={previewName} />
          ) : icon ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="brand-logo login-logo" src={icon} alt={previewName} />
          ) : (
            <span className="brand-mark">{(previewName[0] ?? "W").toUpperCase()}</span>
          )}
        </div>

        <div className="setup-steps">
          <span className={step === 1 ? "active" : ""}>1 · Account</span>
          <span className={step === 2 ? "active" : ""}>2 · Branding</span>
        </div>

        {step === 1 ? (
          <form onSubmit={continueToBranding}>
            <div className="field">
              <label htmlFor="setup-username">Username</label>
              <input
                id="setup-username"
                type="text"
                autoComplete="username"
                autoFocus
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="setup-name">Display name</label>
              <input
                id="setup-name"
                type="text"
                autoComplete="name"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="setup-password">Password</label>
              <input
                id="setup-password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="setup-confirm">Confirm password</label>
              <input
                id="setup-confirm"
                type="password"
                autoComplete="new-password"
                minLength={8}
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                required
              />
            </div>
            {requiresToken && (
              <div className="field">
                <label htmlFor="setup-token">Setup token</label>
                <input
                  id="setup-token"
                  type="password"
                  autoComplete="off"
                  value={setupToken}
                  onChange={(event) => setSetupToken(event.target.value)}
                  required
                />
                <p className="field-hint">
                  The value of the <code>SETUP_TOKEN</code> environment variable.
                </p>
              </div>
            )}
            {error && <p className="error-text">{error}</p>}
            <div className="setup-actions">
              <span />
              <button type="submit" className="btn btn-primary">
                Continue
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={finish}>
            <div className="field">
              <label htmlFor="setup-site">Site name</label>
              <input
                id="setup-site"
                type="text"
                value={siteName}
                onChange={(event) => setSiteName(event.target.value)}
                required
              />
            </div>
            <ImageField label="Header" value={header} onChange={setHeader} />
            <ImageField label="Icon" value={icon} onChange={setIcon} />
            <p className="field-hint">
              The header sits at the top of the sidebar. The square icon is
              used in the sidebar and as the browser favicon.
            </p>
            <ColorField label="Accent colour" value={accent} onChange={setAccent} />
            <ColorField label="Link colour" value={link} onChange={setLink} />
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={publicAccess}
                onChange={(event) => setPublicAccess(event.target.checked)}
              />
              <span>Public access</span>
            </label>
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={allowSignup}
                onChange={(event) => setAllowSignup(event.target.checked)}
              />
              <span>Allow local sign-ups</span>
            </label>
            {error && <p className="error-text">{error}</p>}
            <div className="setup-actions">
              <button type="button" className="btn" onClick={() => setStep(1)}>
                Back
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? "Finishing…" : "Finish setup"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
