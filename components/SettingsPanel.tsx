"use client";

import { useEffect, useRef, useState } from "react";
import type { ComponentType } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ApiToken, SafeUser, Settings } from "@/lib/types";
import type { ChangelogEntry } from "@/lib/changelog";
import { useDialogFocus } from "@/lib/use-dialog-focus";
import Avatar from "./Avatar";
import { ColorField, ImageField } from "./FormFields";
import {
  FileIcon,
  ImageIcon,
  RefreshIcon,
  ShieldIcon,
  UsersIcon,
} from "./icons";
import UpdateChanges from "./UpdateChanges";

type SectionId =
  | "branding"
  | "appearance"
  | "home"
  | "templates"
  | "access"
  | "sso"
  | "users"
  | "api"
  | "update";

type CategoryId = "site" | "templates" | "access" | "users" | "updates";

type UpdateAction = "check" | "update" | "rollback";

type UpdateStatus = {
  action: UpdateAction;
  state: "running" | "success" | "error";
  message: string;
  currentVersion: string | null;
  currentCommit: string | null;
  availableVersion: string | null;
  availableCommit: string | null;
  updateAvailable: boolean | null;
  startedAt: string;
  finishedAt: string | null;
  log: string[];
};

type UpdateInfo = {
  installed: boolean;
  currentVersion: string;
  status: UpdateStatus | null;
  pending: { action: UpdateAction; requestedAt: string } | null;
  changelog?: ChangelogEntry[] | null;
};

function shortDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toISOString().slice(0, 10);
}

const CATEGORIES: {
  id: CategoryId;
  label: string;
  description: string;
  Icon: ComponentType<{ size?: number }>;
  sections: SectionId[];
}[] = [
  {
    id: "site",
    label: "Site",
    description: "Branding, colours and the home page",
    Icon: ImageIcon,
    sections: ["branding", "appearance", "home"],
  },
  {
    id: "templates",
    label: "Templates",
    description: "Starting pages for new pages",
    Icon: FileIcon,
    sections: ["templates"],
  },
  {
    id: "access",
    label: "Access",
    description: "Public reading, sign-ups and single sign-on",
    Icon: ShieldIcon,
    sections: ["access", "sso"],
  },
  {
    id: "users",
    label: "Users",
    description: "Accounts, roles and API tokens",
    Icon: UsersIcon,
    sections: ["users", "api"],
  },
  {
    id: "updates",
    label: "Updates",
    description: "Version, update checks and rollback",
    Icon: RefreshIcon,
    sections: ["update"],
  },
];

export default function SettingsPanel({
  initial,
  hasSecret: initialHasSecret,
  users: initialUsers,
  tokens: initialTokens,
  pages,
  homeSlug,
  currentUserId,
  version,
}: {
  initial: Settings;
  hasSecret: boolean;
  users: SafeUser[];
  tokens: ApiToken[];
  pages: { slug: string; title: string; template: boolean }[];
  homeSlug: string;
  currentUserId: string;
  version: string;
}) {
  const router = useRouter();
  const [form, setForm] = useState<Settings>(initial);
  const [category, setCategory] = useState<CategoryId | null>(null);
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
  const [templateError, setTemplateError] = useState("");
  const [templateToAdd, setTemplateToAdd] = useState("");
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [updateOffline, setUpdateOffline] = useState(false);
  const [updateError, setUpdateError] = useState("");
  const [updateRequesting, setUpdateRequesting] = useState(false);
  const [updatePoll, setUpdatePoll] = useState(0);
  const [updateConfirm, setUpdateConfirm] = useState<"update" | "rollback" | null>(
    null,
  );
  const updateConfirmRef = useRef<HTMLDivElement>(null);

  useDialogFocus(
    updateConfirmRef,
    () => setUpdateConfirm(null),
    Boolean(updateConfirm),
  );

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function load() {
      try {
        const res = await fetch("/api/update", { cache: "no-store" });
        const data = (await res.json().catch(() => ({}))) as UpdateInfo & {
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok || typeof data.installed !== "boolean") {
          setUpdateError(data.error || "Could not read the update status");
        } else {
          setUpdateInfo(data);
          setUpdateError("");
        }
        setUpdateOffline(false);
        const active =
          Boolean(data.pending) || data.status?.state === "running";
        timer = setTimeout(() => void load(), active ? 1500 : 60000);
      } catch {
        if (cancelled) return;
        setUpdateOffline(true);
        timer = setTimeout(() => void load(), 4000);
      }
    }

    void load();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [category, updatePoll]);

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

  async function addTemplate() {
    if (!templateToAdd) return;
    setTemplateError("");
    const res = await fetch("/api/templates", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ slug: templateToAdd }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setTemplateError(data.error || "Could not add the template");
      return;
    }
    setTemplateToAdd("");
    router.refresh();
  }

  async function removeTemplate(slug: string) {
    setTemplateError("");
    const res = await fetch(`/api/templates?slug=${encodeURIComponent(slug)}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setTemplateError(data.error || "Could not remove the template");
      return;
    }
    router.refresh();
  }

  async function runUpdate(action: UpdateAction) {
    if (updateRequesting) return;
    setUpdateRequesting(true);
    setUpdateError("");
    try {
      const res = await fetch("/api/update", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
      };
      if (!res.ok) {
        setUpdateError(data.error || "Could not start the update");
        return;
      }
      setUpdateInfo((previous) =>
        previous
          ? { ...previous, pending: { action, requestedAt: new Date().toISOString() } }
          : previous,
      );
      setUpdateOffline(false);
      setUpdatePoll((count) => count + 1);
    } catch {
      setUpdateError("Could not start the update");
    } finally {
      setUpdateRequesting(false);
    }
  }

  const active = CATEGORIES.find((entry) => entry.id === category);
  const visible = active?.sections ?? [];
  const templatePages = pages.filter((page) => page.template);
  const addablePages = pages.filter(
    (page) => !page.template && page.slug !== homeSlug,
  );
  const updateStatus = updateInfo?.status ?? null;
  const updatePending = updateInfo?.pending ?? null;
  const updateRunning =
    Boolean(updatePending) || updateStatus?.state === "running";
  const updateBusy = updateRequesting || updateRunning || updateOffline;
  const updateIsCheck =
    (updatePending?.action ?? updateStatus?.action) === "check";
  const updateBadge = Boolean(
    updateInfo?.installed && updateInfo.status?.updateAvailable === true,
  );
  const updateBadgeText = updateInfo?.status?.availableVersion
    ? `v${updateInfo.status.availableVersion} available`
    : "Update available";
  const updateChanges =
    updateBadge && updateInfo?.changelog ? updateInfo.changelog : [];
  const updateChangesTitle =
    updateChanges.length > 1
      ? `Changes since v${updateStatus?.currentVersion ?? version}`
      : updateStatus?.availableVersion
        ? `What's new in v${updateStatus.availableVersion}`
        : "What's new";

  return (
    <div className="settings-page">
      <header className="settings-topbar">
        <Link href="/" className="settings-back" aria-label="Back" title="Back">
          ←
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
          {category === null ? (
            <>
              <div className="settings-hero">
                <h2>Wiki Management</h2>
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

              <div className="settings-tiles">
                {CATEGORIES.map(({ id, label, description, Icon }) => {
                  const tile = (
                    <>
                      <span className="tile-icon">
                        <Icon size={17} />
                      </span>
                      <span className="tile-body">
                        <span className="tile-name">{label}</span>
                        <span className="tile-desc">{description}</span>
                        {id === "updates" && updateBadge && (
                          <span className="tile-badge">{updateBadgeText}</span>
                        )}
                      </span>
                    </>
                  );
                  if (id === "updates" && updateChanges.length > 0) {
                    return (
                      <div key={id} className="settings-tile tile-wide">
                        <button
                          type="button"
                          className="tile-head"
                          onClick={() => setCategory(id)}
                        >
                          {tile}
                        </button>
                        <UpdateChanges entries={updateChanges} compact />
                      </div>
                    );
                  }
                  return (
                    <button
                      key={id}
                      type="button"
                      className="settings-tile"
                      onClick={() => setCategory(id)}
                    >
                      {tile}
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              <div className="settings-panel-head">
                <button
                  type="button"
                  className="btn"
                  onClick={() => setCategory(null)}
                  aria-label="All settings"
                >
                  ←
                </button>
                <h2>{active?.label}</h2>
              </div>

              <div className="settings-section">
                {visible.includes("branding") && (
                  <div className="settings-card">
                    <h3 className="settings-card-title">Branding</h3>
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

                {visible.includes("appearance") && (
                  <div className="settings-card">
                    <h3 className="settings-card-title">Appearance</h3>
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

                {visible.includes("home") && (
                  <div className="settings-card">
                    <h3 className="settings-card-title">Home page</h3>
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

                {visible.includes("templates") && (
                  <div className="settings-card">
                    <h3 className="settings-card-title">Templates</h3>
                    <p>
                      Template pages are starting points for new pages. Mark a
                      page as a template in its editor, or add one here. The
                      home page cannot be a template.
                    </p>
                    {templateError && (
                      <p className="error-text">{templateError}</p>
                    )}
                    <table className="users-table">
                      <thead>
                        <tr>
                          <th>Template</th>
                          <th>Path</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {templatePages.map((page) => (
                          <tr key={page.slug}>
                            <td>
                              <Link href={`/p/${page.slug}`}>{page.title}</Link>
                            </td>
                            <td>
                              <code>{page.slug}</code>
                            </td>
                            <td style={{ textAlign: "right" }}>
                              <Link className="btn" href={`/edit/${page.slug}`}>
                                Edit
                              </Link>{" "}
                              <button
                                type="button"
                                className="btn btn-danger"
                                onClick={() => void removeTemplate(page.slug)}
                              >
                                Remove
                              </button>
                            </td>
                          </tr>
                        ))}
                        {templatePages.length === 0 && (
                          <tr>
                            <td colSpan={3}>No template pages yet.</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                    {addablePages.length > 0 && (
                      <div className="settings-grid" style={{ marginTop: 12 }}>
                        <div className="field">
                          <label htmlFor="template-add">Add a template</label>
                          <select
                            id="template-add"
                            value={templateToAdd}
                            onChange={(event) =>
                              setTemplateToAdd(event.target.value)
                            }
                          >
                            <option value="">Choose a page</option>
                            {addablePages.map((page) => (
                              <option key={page.slug} value={page.slug}>
                                {page.title}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="field">
                          <label aria-hidden="true">&nbsp;</label>
                          <button
                            type="button"
                            className="btn btn-primary"
                            disabled={!templateToAdd}
                            onClick={() => void addTemplate()}
                          >
                            Add template
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {visible.includes("access") && (
                  <div className="settings-card">
                    <h3 className="settings-card-title">Access</h3>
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

                {visible.includes("sso") && (
                  <div className="settings-card">
                    <h3 className="settings-card-title">Single sign-on</h3>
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

                {visible.includes("users") && (
                  <div className="settings-card">
                    <h3 className="settings-card-title">Users</h3>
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
                                <Link href={`/u/${encodeURIComponent(user.id)}`}>
                                  {user.name}
                                </Link>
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

                {visible.includes("api") && (
                  <div className="settings-card">
                    <h3 className="settings-card-title">API tokens</h3>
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

                {visible.includes("update") && (
                  <div className="settings-card update-card">
                    <h3 className="settings-card-title">Updates</h3>
                    {!updateInfo ? (
                      <p>
                        {updateOffline
                          ? "Waiting for the wiki to answer…"
                          : "Reading the update status…"}
                      </p>
                    ) : !updateInfo.installed ? (
                      <>
                        <p>
                          This wiki cannot update itself from Settings yet. Web
                          updates use a small updater that the host installer
                          adds.
                        </p>
                        <p>
                          On the installed wiki, run this in a terminal, then
                          reload this page:
                        </p>
                        <pre className="update-log">
                          sudo bash /opt/plutowiki/app/update.sh
                        </pre>
                        <p>
                          If the message stays after that, run the same command
                          once more: the first run downloads the new script, and
                          the second run adds the updater. After that, update
                          checks, updates and rollbacks work from this page.
                          Pages, uploads, accounts and settings are never
                          touched by an update.
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="update-current">
                          <span>
                            Running <strong>v{updateInfo.currentVersion || version}</strong>
                          </span>
                          {updateStatus?.currentCommit && (
                            <code>{updateStatus.currentCommit}</code>
                          )}
                        </p>
                        <p>
                          Updates fetch the latest version from the repository,
                          install its dependencies, rebuild the site and
                          restart it. Pages, uploads, accounts and settings are
                          kept.
                        </p>

                        {updateOffline && (
                          <div className="update-status">
                            <p>The wiki is restarting and will answer again shortly.</p>
                            <p>This page reconnects by itself.</p>
                          </div>
                        )}

                        {!updateOffline && updateRunning && (
                          <div className="update-status">
                            <p>
                              {updatePending &&
                              updateStatus?.state !== "running"
                                ? "Request queued…"
                                : updateStatus?.message || "Working…"}
                            </p>
                            <p>
                              {updateIsCheck
                                ? "This only reads the repository and changes nothing."
                                : "This takes a few minutes. The wiki comes back on its own when it is done."}
                            </p>
                          </div>
                        )}

                        {!updateOffline && !updateRunning && updateStatus && (
                          <div
                            className={`update-status${
                              updateStatus.state === "error"
                                ? " update-status-error"
                                : updateStatus.action === "check" &&
                                    updateStatus.updateAvailable === false
                                  ? " update-status-success"
                                  : updateStatus.action !== "check" &&
                                      updateStatus.state === "success"
                                    ? " update-status-success"
                                    : ""
                            }`}
                          >
                            {updateStatus.state === "error" ? (
                              <>
                                <p>{updateStatus.message}</p>
                                <p>
                                  The wiki data was not changed. Check the output
                                  below, or run the updater in a terminal.
                                </p>
                              </>
                            ) : updateStatus.action === "check" ? (
                              updateStatus.updateAvailable ? (
                                <>
                                  <p>
                                    Update available:{" "}
                                    <strong>
                                      v{updateStatus.availableVersion}
                                    </strong>
                                    {updateStatus.availableCommit
                                      ? ` (${updateStatus.availableCommit})`
                                      : ""}
                                    .
                                  </p>
                                  <p>
                                    Running v{updateStatus.currentVersion}. Press
                                    Update now to install it.
                                  </p>
                                </>
                              ) : updateStatus.updateAvailable === false ? (
                                <p>
                                  This wiki is up to date on v
                                  {updateStatus.currentVersion}.
                                </p>
                              ) : (
                                <p>{updateStatus.message}</p>
                              )
                            ) : (
                              <>
                                <p>{updateStatus.message}</p>
                                {updateStatus.state === "success" && (
                                  <p>
                                    Reload the page to use it.
                                    <button
                                      type="button"
                                      className="btn"
                                      onClick={() => window.location.reload()}
                                    >
                                      Reload
                                    </button>
                                  </p>
                                )}
                              </>
                            )}
                          </div>
                        )}

                        {!updateOffline &&
                          !updateRunning &&
                          updateChanges.length > 0 && (
                            <div className="update-changelog">
                              <h4>{updateChangesTitle}</h4>
                              <UpdateChanges entries={updateChanges} />
                            </div>
                          )}

                        <div className="update-actions">
                          <button
                            type="button"
                            className="btn"
                            onClick={() => void runUpdate("check")}
                            disabled={updateBusy}
                          >
                            Check for updates
                          </button>
                          <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() => setUpdateConfirm("update")}
                            disabled={updateBusy}
                          >
                            Update now
                          </button>
                          <button
                            type="button"
                            className="btn"
                            onClick={() => setUpdateConfirm("rollback")}
                            disabled={updateBusy}
                          >
                            Roll back
                          </button>
                        </div>
                        {updateError && (
                          <p className="error-text">{updateError}</p>
                        )}
                        <p className="field-hint">
                          Update now installs the latest version even when no
                          check was run. Roll back rebuilds the version that ran
                          before the last update.
                        </p>
                        {updateStatus && updateStatus.log.length > 0 && (
                          <details className="update-log-wrap">
                            <summary>Last output</summary>
                            <pre className="update-log">
                              {updateStatus.log.join("\n")}
                            </pre>
                          </details>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {updateConfirm && (
        <div className="modal-backdrop" onClick={() => setUpdateConfirm(null)}>
          <div
            ref={updateConfirmRef}
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-label={
              updateConfirm === "update" ? "Update PlutoWiki" : "Roll back"
            }
            onClick={(event) => event.stopPropagation()}
          >
            <h3>
              {updateConfirm === "update" ? "Update PlutoWiki?" : "Roll back?"}
            </h3>
            <p>
              {updateConfirm === "update"
                ? "It fetches the latest version, rebuilds the site and restarts it. Pages, uploads and settings are not touched. The site may be unavailable for a minute or two."
                : "It rebuilds the version that ran before the last update and restarts the site. Pages, uploads and settings are not touched."}
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn"
                onClick={() => setUpdateConfirm(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  const action = updateConfirm;
                  setUpdateConfirm(null);
                  void runUpdate(action);
                }}
              >
                {updateConfirm === "update" ? "Update now" : "Roll back"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
