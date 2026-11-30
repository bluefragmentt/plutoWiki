"use client";

import { useEffect, useState } from "react";
import type { ComponentType } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { SafeUser, Settings } from "@/lib/types";
import { ColorField, ImageField } from "./FormFields";
import {
  HomeIcon,
  ImageIcon,
  KeyIcon,
  PaletteIcon,
  ShieldIcon,
  UsersIcon,
} from "./icons";

type SectionId = "branding" | "appearance" | "home" | "access" | "sso" | "users";

const SECTIONS: {
  id: SectionId;
  label: string;
  Icon: ComponentType<{ size?: number }>;
}[] = [
  { id: "branding", label: "Branding", Icon: ImageIcon },
  { id: "appearance", label: "Appearance", Icon: PaletteIcon },
  { id: "home", label: "Home page", Icon: HomeIcon },
  { id: "access", label: "Access", Icon: ShieldIcon },
  { id: "sso", label: "Single sign-on", Icon: KeyIcon },
  { id: "users", label: "Users", Icon: UsersIcon },
];

export default function SettingsPanel({
  initial,
  hasSecret: initialHasSecret,
  users: initialUsers,
  pages,
  currentUserId,
}: {
  initial: Settings;
  hasSecret: boolean;
  users: SafeUser[];
  pages: { slug: string; title: string }[];
  currentUserId: string;
}) {
  const router = useRouter();
  const [form, setForm] = useState<Settings>(initial);
  const [section, setSection] = useState<SectionId | null>(null);
  const [users, setUsers] = useState<SafeUser[]>(initialUsers);
  const [hasSecret, setHasSecret] = useState(initialHasSecret);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [origin, setOrigin] = useState("");
  const [userError, setUserError] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  function update(sectionName: keyof Settings, patch: Record<string, unknown>) {
    setForm((previous) => ({
      ...previous,
      [sectionName]: { ...(previous[sectionName] as object), ...patch },
    }));
  }

  async function save() {
    if (saving) return;
    setSaving(true);
    setMessage("");
    setError("");
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        settings?: { oidc?: { hasClientSecret?: boolean } };
      };
      if (!res.ok) {
        setError(data.error || "Could not save settings");
        return;
      }
      setMessage("Saved");
      setHasSecret(
        Boolean(data.settings?.oidc?.hasClientSecret) ||
          Boolean(form.oidc.clientSecret),
      );
      setForm((previous) => ({
        ...previous,
        oidc: { ...previous.oidc, clientSecret: "" },
      }));
      router.refresh();
    } catch {
      setError("Could not save settings");
    } finally {
      setSaving(false);
    }
  }

  async function changeRole(id: string, role: "admin" | "user") {
    setUserError("");
    const res = await fetch("/api/users", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, role }),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setUserError(data.error || "Could not update user");
      return;
    }
    setUsers((previous) =>
      previous.map((user) => (user.id === id ? { ...user, role } : user)),
    );
  }

  async function removeUser(id: string, label: string) {
    if (!window.confirm(`Remove the account "${label}"?`)) return;
    setUserError("");
    const res = await fetch(`/api/users?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setUserError(data.error || "Could not remove user");
      return;
    }
    setUsers((previous) => previous.filter((user) => user.id !== id));
  }

  const active = SECTIONS.find((entry) => entry.id === section);

  return (
    <div className="settings-page">
      <header className="settings-topbar">
        <Link href="/" className="settings-back">
          ← {form.site.name}
        </Link>
        <h1>Settings</h1>
        <div className="topbar-spacer" />
        {message && <span className="success-text">{message}</span>}
        {error && <span className="error-text">{error}</span>}
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => void save()}
          disabled={saving}
        >
          {saving ? "Saving…" : "Save"}
        </button>
      </header>

      <div className="settings-body">
        <div className="settings-inner">
          {section === null ? (
            <div className="settings-tiles">
              {SECTIONS.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  className="settings-tile"
                  onClick={() => setSection(id)}
                >
                  <Icon size={22} />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          ) : (
            <>
              <div className="settings-panel-head">
                <button
                  type="button"
                  className="btn"
                  onClick={() => setSection(null)}
                  aria-label="All settings"
                >
                  ←
                </button>
                <h2>{active?.label}</h2>
              </div>

              <div className="settings-section">
                {section === "branding" && (
                  <>
                    <div className="settings-grid">
                      <div className="field">
                        <label htmlFor="site-name">Site name</label>
                        <input
                          id="site-name"
                          type="text"
                          value={form.site.name}
                          onChange={(event) =>
                            update("site", { name: event.target.value })
                          }
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="site-logo-text">Logo text</label>
                        <input
                          id="site-logo-text"
                          type="text"
                          maxLength={12}
                          value={form.site.logoText}
                          onChange={(event) =>
                            update("site", { logoText: event.target.value })
                          }
                        />
                      </div>
                    </div>
                    <div className="field">
                      <label htmlFor="site-description">Description</label>
                      <input
                        id="site-description"
                        type="text"
                        value={form.site.description}
                        onChange={(event) =>
                          update("site", { description: event.target.value })
                        }
                      />
                    </div>
                    <ImageField
                      label="Header"
                      value={form.site.header}
                      onChange={(value) => update("site", { header: value })}
                    />
                    <ImageField
                      label="Logo"
                      value={form.site.logo}
                      onChange={(value) => update("site", { logo: value })}
                    />
                    <div className="field">
                      <label htmlFor="site-footer">Footer</label>
                      <input
                        id="site-footer"
                        type="text"
                        value={form.site.footer}
                        onChange={(event) =>
                          update("site", { footer: event.target.value })
                        }
                      />
                    </div>
                  </>
                )}

                {section === "appearance" && (
                  <>
                    <div className="settings-grid">
                      <ColorField
                        label="Sidebar background"
                        value={form.theme.sidebarBg}
                        onChange={(value) => update("theme", { sidebarBg: value })}
                      />
                      <ColorField
                        label="Sidebar text"
                        value={form.theme.sidebarText}
                        onChange={(value) => update("theme", { sidebarText: value })}
                      />
                      <ColorField
                        label="Top bar background"
                        value={form.theme.topbarBg}
                        onChange={(value) => update("theme", { topbarBg: value })}
                      />
                      <ColorField
                        label="Top bar text"
                        value={form.theme.topbarText}
                        onChange={(value) => update("theme", { topbarText: value })}
                      />
                      <ColorField
                        label="Content background"
                        value={form.theme.contentBg}
                        onChange={(value) => update("theme", { contentBg: value })}
                      />
                      <ColorField
                        label="Content text"
                        value={form.theme.contentText}
                        onChange={(value) => update("theme", { contentText: value })}
                      />
                      <ColorField
                        label="Editor background"
                        value={form.theme.editorBg}
                        onChange={(value) => update("theme", { editorBg: value })}
                      />
                      <ColorField
                        label="Accent colour"
                        value={form.theme.accent}
                        onChange={(value) => update("theme", { accent: value })}
                      />
                    </div>
                    <ImageField
                      label="Login background"
                      value={form.theme.loginBg}
                      onChange={(value) => update("theme", { loginBg: value })}
                    />
                    <div className="field">
                      <label htmlFor="login-overlay">
                        Login dimming · {form.theme.loginOverlay}%
                      </label>
                      <input
                        id="login-overlay"
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={form.theme.loginOverlay}
                        onChange={(event) =>
                          update("theme", {
                            loginOverlay: Number(event.target.value),
                          })
                        }
                      />
                    </div>
                  </>
                )}

                {section === "home" && (
                  <div className="field">
                    <label htmlFor="home-page">Home page</label>
                    <select
                      id="home-page"
                      value={form.site.homePage}
                      onChange={(event) =>
                        update("site", { homePage: event.target.value })
                      }
                    >
                      <option value="">Automatic</option>
                      {pages.map((page) => (
                        <option key={page.slug} value={page.slug}>
                          {page.title}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {section === "access" && (
                  <>
                    <label className="checkbox-row">
                      <input
                        type="checkbox"
                        checked={form.access.publicAccess}
                        onChange={(event) =>
                          update("access", {
                            publicAccess: event.target.checked,
                          })
                        }
                      />
                      <span>Public access</span>
                    </label>
                    <label className="checkbox-row">
                      <input
                        type="checkbox"
                        checked={form.access.allowSignup}
                        onChange={(event) =>
                          update("access", {
                            allowSignup: event.target.checked,
                          })
                        }
                      />
                      <span>Allow local account sign-ups</span>
                    </label>
                  </>
                )}

                {section === "sso" && (
                  <>
                    <label className="checkbox-row">
                      <input
                        type="checkbox"
                        checked={form.oidc.enabled}
                        onChange={(event) => {
                          const enabled = event.target.checked;
                          update("oidc", { enabled });
                          if (enabled) update("access", { allowSignup: false });
                        }}
                      />
                      <span>Enable OIDC sign-in</span>
                    </label>
                    <div className="settings-grid">
                      <div className="field">
                        <label htmlFor="oidc-name">Button label</label>
                        <input
                          id="oidc-name"
                          type="text"
                          value={form.oidc.name}
                          onChange={(event) =>
                            update("oidc", { name: event.target.value })
                          }
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="oidc-scopes">Scopes</label>
                        <input
                          id="oidc-scopes"
                          type="text"
                          value={form.oidc.scopes}
                          onChange={(event) =>
                            update("oidc", { scopes: event.target.value })
                          }
                        />
                      </div>
                    </div>
                    <div className="field">
                      <label htmlFor="oidc-issuer">Issuer URL</label>
                      <input
                        id="oidc-issuer"
                        type="url"
                        value={form.oidc.issuer}
                        placeholder="https://authentik.example.com/application/o/wiki/"
                        onChange={(event) =>
                          update("oidc", { issuer: event.target.value })
                        }
                      />
                    </div>
                    <div className="settings-grid">
                      <div className="field">
                        <label htmlFor="oidc-client-id">Client ID</label>
                        <input
                          id="oidc-client-id"
                          type="text"
                          value={form.oidc.clientId}
                          onChange={(event) =>
                            update("oidc", { clientId: event.target.value })
                          }
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="oidc-client-secret">Client secret</label>
                        <input
                          id="oidc-client-secret"
                          type="password"
                          value={form.oidc.clientSecret}
                          placeholder={hasSecret ? "••••••••" : ""}
                          onChange={(event) =>
                            update("oidc", {
                              clientSecret: event.target.value,
                            })
                          }
                        />
                      </div>
                    </div>
                    <div className="field">
                      <label htmlFor="oidc-redirect">Redirect URI</label>
                      <input
                        id="oidc-redirect"
                        type="text"
                        readOnly
                        value={`${origin || "https://your-wiki"}/api/auth/callback/oidc`}
                        onFocus={(event) => event.currentTarget.select()}
                      />
                    </div>
                  </>
                )}

                {section === "users" && (
                  <>
                    <table className="users-table">
                      <thead>
                        <tr>
                          <th>Name</th>
                          <th>Login</th>
                          <th>Role</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {users.map((user) => (
                          <tr key={user.id}>
                            <td>{user.name}</td>
                            <td>
                              {user.provider === "oidc"
                                ? user.email ?? "OIDC"
                                : user.username ?? "—"}
                            </td>
                            <td>
                              <select
                                value={user.role}
                                aria-label={`Role for ${user.name}`}
                                disabled={user.id === currentUserId}
                                onChange={(event) =>
                                  void changeRole(
                                    user.id,
                                    event.target.value as "admin" | "user",
                                  )
                                }
                              >
                                <option value="admin">Administrator</option>
                                <option value="user">User</option>
                              </select>
                            </td>
                            <td style={{ textAlign: "right" }}>
                              {user.id !== currentUserId && (
                                <button
                                  type="button"
                                  className="btn btn-danger"
                                  onClick={() => void removeUser(user.id, user.name)}
                                >
                                  Remove
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {userError && <p className="error-text">{userError}</p>}
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
