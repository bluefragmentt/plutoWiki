"use client";

import { useEffect, useState } from "react";
import type { ComponentType } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ApiToken, SafeUser, Settings } from "@/lib/types";
import Avatar from "./Avatar";
import { ColorField, ImageField } from "./FormFields";
import {
  HomeIcon,
  ImageIcon,
  KeyIcon,
  PaletteIcon,
  ShieldIcon,
  UsersIcon,
} from "./icons";

type SectionId =
  | "branding"
  | "appearance"
  | "home"
  | "access"
  | "sso"
  | "users"
  | "api";

function shortDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toISOString().slice(0, 10);
}

const SECTIONS: {
  id: SectionId;
  label: string;
  description: string;
  group: string;
  Icon: ComponentType<{ size?: number }>;
}[] = [
  {
    id: "branding",
    label: "Branding",
    description: "Site name, header, icon and logo",
    group: "Site",
    Icon: ImageIcon,
  },
  {
    id: "appearance",
    label: "Appearance",
    description: "Colours, links and the login background",
    group: "Site",
    Icon: PaletteIcon,
  },
  {
    id: "home",
    label: "Home page",
    description: "Where the wiki opens",
    group: "Site",
    Icon: HomeIcon,
  },
  {
    id: "access",
    label: "Access",
    description: "Public reading and sign-ups",
    group: "Access",
    Icon: ShieldIcon,
  },
  {
    id: "sso",
    label: "Single sign-on",
    description: "Connect a generic OIDC provider",
    group: "Access",
    Icon: KeyIcon,
  },
  {
    id: "users",
    label: "Users",
    description: "Accounts and their roles",
    group: "People",
    Icon: UsersIcon,
  },
  {
    id: "api",
    label: "API tokens",
    description: "Let scripts and agents make changes",
    group: "People",
    Icon: KeyIcon,
  },
];

const GROUPS = ["Site", "Access", "People"];

export default function SettingsPanel({
  initial,
  hasSecret: initialHasSecret,
  users: initialUsers,
  tokens: initialTokens,
  pages,
  currentUserId,
  version,
}: {
  initial: Settings;
  hasSecret: boolean;
  users: SafeUser[];
  tokens: ApiToken[];
  pages: { slug: string; title: string }[];
  currentUserId: string;
  version: string;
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
  const [tokens, setTokens] = useState<ApiToken[]>(initialTokens);
  const [tokenName, setTokenName] = useState("");
  const [newToken, setNewToken] = useState("");
  const [tokenError, setTokenError] = useState("");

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

  async function createToken() {
    if (!tokenName.trim()) return;
    setTokenError("");
    setNewToken("");
    const res = await fetch("/api/tokens", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: tokenName.trim() }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      token?: string;
      apiToken?: ApiToken;
    };
    if (!res.ok || !data.token || !data.apiToken) {
      setTokenError(data.error || "Could not create the token");
      return;
    }
    setTokens((previous) => [data.apiToken!, ...previous]);
    setNewToken(data.token);
    setTokenName("");
  }

  async function revokeToken(id: string, label: string) {
    if (
      !window.confirm(
        `Revoke the API token "${label}"? Anything using it stops working immediately.`,
      )
    ) {
      return;
    }
    setTokenError("");
    const res = await fetch(`/api/tokens?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setTokenError(data.error || "Could not revoke the token");
      return;
    }
    setTokens((previous) => previous.filter((token) => token.id !== id));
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
            <>
              <div className="settings-hero">
                <h2>Make it yours</h2>
                <p>
                  How this wiki looks, who can read and write it, and what is
                  allowed to talk to it.
                </p>
                <div className="settings-hero-meta">
                  <span className="settings-hero-chip">{form.site.name}</span>
                  <span className="settings-hero-chip settings-hero-version">
                    v{version}
                  </span>
                  <span className="settings-hero-chip">
                    {form.access.publicAccess ? "Public reading" : "Private"}
                  </span>
                  <span className="settings-hero-chip">
                    {users.length} {users.length === 1 ? "account" : "accounts"}
                  </span>
                </div>
              </div>

              {GROUPS.map((group) => (
                <section className="settings-group" key={group}>
                  <h3 className="settings-group-title">{group}</h3>
                  <div className="settings-tiles">
                    {SECTIONS.filter((entry) => entry.group === group).map(
                      ({ id, label, description, Icon }) => (
                        <button
                          key={id}
                          type="button"
                          className="settings-tile"
                          onClick={() => setSection(id)}
                        >
                          <span className="tile-icon">
                            <Icon size={17} />
                          </span>
                          <span className="tile-body">
                            <span className="tile-name">{label}</span>
                            <span className="tile-desc">{description}</span>
                          </span>
                        </button>
                      ),
                    )}
                  </div>
                </section>
              ))}
            </>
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
                  <div className="settings-card">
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
                    <p className="field-hint">
                      A wide image at the top of the sidebar. It replaces the
                      icon and site name there.
                    </p>
                    <ImageField
                      label="Icon"
                      value={form.site.icon}
                      onChange={(value) => update("site", { icon: value })}
                    />
                    <p className="field-hint">
                      The square mark next to the site name in the sidebar, and
                      the browser favicon.
                    </p>
                    <ImageField
                      label="Logo"
                      value={form.site.logo}
                      onChange={(value) => update("site", { logo: value })}
                    />
                    <p className="field-hint">
                      Shown everywhere else, such as the login page. Falls back
                      to the icon.
                    </p>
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
                  </div>
                )}

                {section === "appearance" && (
                  <div className="settings-card">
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
                      <ColorField
                        label="Link colour"
                        value={form.theme.link}
                        onChange={(value) => update("theme", { link: value })}
                      />
                    </div>
                    <p className="field-hint">
                      The accent colour fills buttons, active rows and highlights.
                      The link colour is used for links in pages and navigation.
                    </p>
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
                  </div>
                )}

                {section === "home" && (
                  <div className="settings-card">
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
                    <p className="field-hint">
                      Automatic uses the page pinned as home, then “home”, then
                      the first page alphabetically.
                    </p>
                  </div>
                )}

                {section === "access" && (
                  <div className="settings-card">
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
                      <span>
                        Public access
                        <small>Anyone can read pages; editing still needs a login.</small>
                      </span>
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
                      <span>
                        Allow local account sign-ups
                        <small>New accounts can be created from the login page.</small>
                      </span>
                    </label>
                  </div>
                )}

                {section === "sso" && (
                  <div className="settings-card">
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
                  </div>
                )}

                {section === "users" && (
                  <div className="settings-card">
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
                            <td>
                              <span className="user-cell">
                                <Avatar
                                  name={user.name}
                                  src={user.avatar}
                                  size={22}
                                />
                                {user.username ? (
                                  <Link
                                    href={`/u/${encodeURIComponent(user.username)}`}
                                  >
                                    {user.name}
                                  </Link>
                                ) : (
                                  user.name
                                )}
                              </span>
                            </td>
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
                                <option value="admin">Admin</option>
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
                  </div>
                )}

                {section === "api" && (
                  <div className="settings-card">
                    <p>
                      API tokens let scripts and agents change pages, branches,
                      accounts and settings through <code>/api/admin</code>. A
                      token acts as the admin who created it, so keep it private
                      and revoke it when a script stops using it. See API.md for
                      the full reference.
                    </p>
                    {newToken ? (
                      <div className="field">
                        <label htmlFor="new-token">New token</label>
                        <input
                          id="new-token"
                          type="text"
                          readOnly
                          value={newToken}
                          onFocus={(event) => event.currentTarget.select()}
                        />
                        <p className="field-hint">
                          Copy it now: it is shown once and cannot be read
                          again. Only a hash is stored on disk.
                        </p>
                        <button
                          type="button"
                          className="btn"
                          onClick={() => setNewToken("")}
                        >
                          Done
                        </button>
                      </div>
                    ) : (
                      <div className="settings-grid">
                        <div className="field">
                          <label htmlFor="token-name">Token name</label>
                          <input
                            id="token-name"
                            type="text"
                            maxLength={60}
                            placeholder="Backup script"
                            value={tokenName}
                            onChange={(event) =>
                              setTokenName(event.target.value)
                            }
                          />
                        </div>
                        <div className="field">
                          <label aria-hidden="true">&nbsp;</label>
                          <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() => void createToken()}
                            disabled={!tokenName.trim()}
                          >
                            Create token
                          </button>
                        </div>
                      </div>
                    )}
                    <table className="users-table">
                      <thead>
                        <tr>
                          <th>Name</th>
                          <th>Token</th>
                          <th>Created</th>
                          <th>Last used</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {tokens.map((token) => (
                          <tr key={token.id}>
                            <td>{token.name}</td>
                            <td>
                              <code>{token.prefix}</code>
                            </td>
                            <td>{shortDate(token.createdAt)}</td>
                            <td>{shortDate(token.lastUsedAt)}</td>
                            <td style={{ textAlign: "right" }}>
                              <button
                                type="button"
                                className="btn btn-danger"
                                onClick={() =>
                                  void revokeToken(token.id, token.name)
                                }
                              >
                                Revoke
                              </button>
                            </td>
                          </tr>
                        ))}
                        {tokens.length === 0 && (
                          <tr>
                            <td colSpan={5}>No API tokens yet.</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                    {tokenError && (
                      <p className="error-text">{tokenError}</p>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
