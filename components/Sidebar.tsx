"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { PageTreeNode, PublicSettings } from "@/lib/types";
import { getRecents, type Recent } from "@/lib/client-prefs";
import { confirmLeave } from "@/lib/leave-guard";
import Brand from "./Brand";
import {
  BranchIcon,
  ChevronIcon,
  FileIcon,
  HomeIcon,
  PlusIcon,
  SearchIcon,
} from "./icons";

type SearchHit = { slug: string; title: string; snippet: string };

type Dialog = { type: "page" | "branch"; parent: string };

const EXPANDED_KEY = "wiki.expanded";

function decode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function collectBranches(
  nodes: PageTreeNode[],
  output: { path: string; label: string }[] = [{ path: "", label: "/ (root)" }],
) {
  for (const node of nodes) {
    if (node.type === "branch") {
      output.push({ path: node.path, label: node.path });
      collectBranches(node.children, output);
    }
  }
  return output;
}

export default function Sidebar({
  settings,
  tree,
  home,
  canEdit,
  open,
  onNavigate,
}: {
  settings: PublicSettings;
  tree: PageTreeNode[];
  home: { slug: string; title: string } | null;
  canEdit: boolean;
  open: boolean;
  onNavigate: () => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchHit[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const dragSource = useRef("");
  const [recents, setRecents] = useState<Recent[]>([]);

  const currentSlug = useMemo(() => {
    const match = pathname?.match(/^\/(?:p|edit)\/(.+)$/);
    return match ? decode(match[1]) : "";
  }, [pathname]);

  const currentBranch = useMemo(() => {
    const match = pathname?.match(/^\/b\/(.+)$/);
    return match ? decode(match[1]) : "";
  }, [pathname]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(EXPANDED_KEY);
      if (raw) setExpanded(JSON.parse(raw) as Record<string, boolean>);
    } catch {
      // ignore malformed storage
    }
  }, []);

  useEffect(() => {
    const sync = () => setRecents(getRecents());
    sync();
    window.addEventListener("wiki:recents", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("wiki:recents", sync);
      window.removeEventListener("storage", sync);
    };
  }, [currentSlug]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuFor(null);
        setResults(null);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) {
      setResults(null);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(term)}`);
        const data = (await res.json()) as { results?: SearchHit[] };
        if (!cancelled) setResults(data.results ?? []);
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  function persistExpanded(next: Record<string, boolean>) {
    setExpanded(next);
    try {
      window.localStorage.setItem(EXPANDED_KEY, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  }

  function isOpen(path: string): boolean {
    if (path in expanded) return expanded[path];
    return (
      Boolean(currentSlug && currentSlug.startsWith(path + "/")) ||
      Boolean(currentBranch && currentBranch.startsWith(path + "/"))
    );
  }

  function toggle(path: string) {
    persistExpanded({ ...expanded, [path]: !isOpen(path) });
  }

  async function call(url: string, body: unknown) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      path?: string;
      slug?: string;
    };
    if (!res.ok) throw new Error(data.error || "Request failed");
    return data;
  }

  async function handleDrop(targetBranch: string, source: string) {
    setDropTarget(null);
    if (!source) return;
    const to =
      targetBranch ||
      (source.includes("/") ? source.slice(source.lastIndexOf("/") + 1) : source);
    try {
      const res = await fetch("/api/move", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ from: source, to }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        window.alert(data.error || "Could not move that item");
        return;
      }
      const data = (await res.json()) as { path?: string };
      if (currentSlug && currentSlug.startsWith(source)) {
        const nextSlug = data.path ?? to;
        const suffix = currentSlug.slice(source.length);
        if (confirmLeave()) router.push(`/p/${nextSlug}${suffix}`);
      }
      router.refresh();
    } catch {
      // ignore network errors
    } finally {
      dragSource.current = "";
    }
  }

  async function submitDialog(event: React.FormEvent) {
    event.preventDefault();
    if (!dialog || !name.trim()) return;
    setBusy(true);
    setError("");
    try {
      if (dialog.type === "page") {
        const data = await call("/api/pages/create", {
          title: name.trim(),
          parent: dialog.parent,
        });
        setDialog(null);
        setName("");
        router.refresh();
        if (confirmLeave()) router.push(`/edit/${data.slug}`);
      } else {
        await call("/api/folders", { name: name.trim(), parent: dialog.parent });
        setDialog(null);
        setName("");
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create");
    } finally {
      setBusy(false);
    }
  }

  async function rename(target: string) {
    setMenuFor(null);
    const next = window.prompt("New path (no .md extension)", target);
    if (!next || next.trim() === target) return;
    try {
      const data = await call("/api/move", { from: target, to: next.trim() });
      if (currentSlug === target && data.path) {
        if (confirmLeave()) router.push(`/p/${data.path}`);
      } else if (currentSlug.startsWith(target + "/") && data.path) {
        if (confirmLeave()) {
          router.push(`/p/${data.path}${currentSlug.slice(target.length)}`);
        }
      }
      router.refresh();
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Could not rename");
    }
  }

  async function remove(target: string, kind: "page" | "branch", label: string) {
    setMenuFor(null);
    const warning =
      kind === "branch"
        ? `Delete the branch "${label}" and every page inside it?`
        : `Delete "${label}"?`;
    if (
      !window.confirm(`${warning} It moves to Deleted pages, where you can restore it.`)
    )
      return;
    try {
      if (kind === "page") {
        const res = await fetch(`/api/pages/${target}`, { method: "DELETE" });
        if (!res.ok) throw new Error("Could not delete page");
      } else {
        const res = await fetch(`/api/folders?path=${encodeURIComponent(target)}`, {
          method: "DELETE",
        });
        if (!res.ok) throw new Error("Could not delete branch");
      }
      if (currentSlug === target || currentSlug.startsWith(target + "/")) {
        if (confirmLeave()) router.push("/");
      }
      router.refresh();
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Could not delete");
    }
  }

  const branchOptions = useMemo(() => collectBranches(tree), [tree]);

  function renderNodes(nodes: PageTreeNode[], depth: number): React.ReactNode {
    return nodes.map((node) => {
      const indent = 6 + depth * 13;
      if (node.type === "branch") {
        const opened = isOpen(node.path);
        const active = currentBranch === node.path;
        return (
          <div key={`branch:${node.path}`}>
            <div
              className={[
                "tree-row",
                "branch-row",
                active ? "active" : "",
                dropTarget === node.path ? "drop-target" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              style={{ paddingLeft: indent }}
              draggable
              onDragStart={(event) => {
                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData("text/plain", node.path);
                dragSource.current = node.path;
              }}
              onDragOver={(event) => {
                event.preventDefault();
                event.stopPropagation();
                setDropTarget(node.path);
              }}
              onDragLeave={() => setDropTarget(null)}
              onDrop={(event) => {
                event.preventDefault();
                event.stopPropagation();
                const from =
                  event.dataTransfer.getData("text/plain") || dragSource.current;
                if (!from || from === node.path || node.path.startsWith(from + "/")) return;
                void handleDrop(node.path, from);
              }}
              title={node.path}
            >
              <button
                type="button"
                className={`tree-chevron branch-toggle ${opened ? "open" : ""}`}
                aria-label={`${opened ? "Collapse" : "Expand"} ${node.name}`}
                aria-expanded={opened}
                onClick={(event) => {
                  event.stopPropagation();
                  toggle(node.path);
                }}
              >
                <ChevronIcon size={11} />
              </button>
              <Link
                href={`/b/${node.path}`}
                className="tree-label branch-label"
                onClick={onNavigate}
              >
                {node.name}
              </Link>
              {canEdit && (
                <button
                  type="button"
                  className="row-menu-btn"
                  aria-label={`Actions for ${node.name}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    setMenuFor(menuFor === node.path ? null : node.path);
                  }}
                >
                  ⋯
                </button>
              )}
              {menuFor === node.path && (
                <div className="row-menu" onClick={(event) => event.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuFor(null);
                      setDialog({ type: "page", parent: node.path });
                      setName("");
                    }}
                  >
                    New page inside
                  </button>
                  <button type="button" onClick={() => void rename(node.path)}>
                    Rename branch
                  </button>
                  <button
                    type="button"
                    className="danger"
                    onClick={() => void remove(node.path, "branch", node.name)}
                  >
                    Delete branch
                  </button>
                </div>
              )}
            </div>
            {opened && <div>{renderNodes(node.children, depth + 1)}</div>}
          </div>
        );
      }

      const active = currentSlug === node.slug;
      return (
        <div key={`page:${node.slug}`} style={{ position: "relative" }}>
          <Link
            href={`/p/${node.slug}`}
            className={`tree-row ${active ? "active" : ""}`}
            style={{ paddingLeft: indent }}
            draggable
            title={node.slug}
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = "move";
              event.dataTransfer.setData("text/plain", node.slug);
              dragSource.current = node.slug;
            }}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              event.stopPropagation();
              const parent = node.slug.includes("/")
                ? node.slug.slice(0, node.slug.lastIndexOf("/"))
                : "";
              const from =
                event.dataTransfer.getData("text/plain") || dragSource.current;
              const fromParent = from.includes("/")
                ? from.slice(0, from.lastIndexOf("/"))
                : "";
              if (!from || from === node.slug || fromParent === parent) return;
              void handleDrop(parent, from);
            }}
            onClick={onNavigate}
          >
            <span className="tree-icon">
              <FileIcon size={14} />
            </span>
            <span className="tree-label">{node.title}</span>
            {canEdit && (
              <button
                type="button"
                className="row-menu-btn"
                aria-label={`Actions for ${node.title}`}
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  setMenuFor(menuFor === node.slug ? null : node.slug);
                }}
              >
                ⋯
              </button>
            )}
          </Link>
          {menuFor === node.slug && (
            <div className="row-menu" style={{ top: 30 }}>
              <button type="button" onClick={() => void rename(node.slug)}>
                Rename page
              </button>
              <button
                type="button"
                className="danger"
                onClick={() => void remove(node.slug, "page", node.title)}
              >
                Delete page
              </button>
            </div>
          )}
        </div>
      );
    });
  }

  return (
    <aside className={`sidebar ${open ? "open" : ""}`}>
      <Link href="/" className="brand" onClick={onNavigate}>
        {settings.site.header ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            className="brand-header"
            src={settings.site.header}
            alt={settings.site.name}
          />
        ) : (
          <>
            <Brand settings={settings} />
            <span className="brand-name">{settings.site.name}</span>
          </>
        )}
      </Link>

      <div className="sidebar-search">
        {canEdit && (
          <button
            type="button"
            className="new-branch-btn"
            aria-label="New branch"
            title="New branch"
            onClick={() => {
              setName("");
              setError("");
              setDialog({ type: "branch", parent: "" });
            }}
          >
            <BranchIcon size={15} />
          </button>
        )}
        <div className="search-box">
          <span className="search-icon">
            <SearchIcon size={14} />
          </span>
          <input
            type="search"
            value={query}
            placeholder="Search pages…"
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && results && results[0]) {
                if (!confirmLeave()) return;
                router.push(`/p/${results[0].slug}`);
                setQuery("");
                setResults(null);
                onNavigate();
              }
              if (event.key === "Escape") {
                setQuery("");
                setResults(null);
              }
            }}
            aria-label="Search pages"
          />
          {query.trim().length > 0 && (
            <div className="search-results">
              {searching && <div className="search-empty">Searching…</div>}
              {!searching && results?.length === 0 && (
                <div className="search-empty">No matches for “{query.trim()}”.</div>
              )}
              {results?.map((hit) => (
                <Link
                  key={hit.slug}
                  href={`/p/${hit.slug}`}
                  className="search-result"
                  onClick={() => {
                    setQuery("");
                    setResults(null);
                    onNavigate();
                  }}
                >
                  <strong>{hit.title}</strong>
                  <span>{hit.snippet || hit.slug}</span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="sidebar-scroll">
        {home && (
          <Link
            href={`/p/${home.slug}`}
            className={`home-pin ${currentSlug === home.slug ? "active" : ""}`}
            onClick={onNavigate}
          >
            <HomeIcon size={14} />
            <span>{home.title}</span>
          </Link>
        )}
        <div
          className="tree-root"
          onDragOver={(event) => {
            event.preventDefault();
            setDropTarget("");
          }}
          onDragLeave={() => setDropTarget(null)}
          onDrop={(event) => {
            event.preventDefault();
            const from =
              event.dataTransfer.getData("text/plain") || dragSource.current;
            if (!from || !from.includes("/")) {
              setDropTarget(null);
              return;
            }
            void handleDrop("", from);
          }}
        >
          {renderNodes(tree, 0)}
        </div>

        <div className="recents">
          <div className="recents-head">
            <h4>Recents</h4>
            <Link href="/recent" onClick={onNavigate}>
              All changes
            </Link>
          </div>
          {recents.map((entry) => (
            <Link key={entry.slug} href={`/p/${entry.slug}`} onClick={onNavigate}>
              {entry.title}
            </Link>
          ))}
        </div>
      </div>

      {canEdit && (
        <div className="sidebar-actions">
          <button
            type="button"
            aria-label="New page"
            title="New page"
            onClick={() => {
              setName("");
              setError("");
              setDialog({ type: "page", parent: "" });
            }}
          >
            <PlusIcon size={15} />
          </button>
        </div>
      )}

      {dialog && (
        <div className="modal-backdrop" onClick={() => setDialog(null)}>
          <div className="modal" onClick={(event) => event.stopPropagation()}>
            <h3>{dialog.type === "page" ? "New page" : "New branch"}</h3>
            <form onSubmit={submitDialog}>
              <div className="field">
                <label htmlFor="new-item-name">
                  {dialog.type === "page" ? "Page title" : "Branch name"}
                </label>
                <input
                  id="new-item-name"
                  type="text"
                  autoFocus
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder={dialog.type === "page" ? "Release notes" : "guides"}
                />
              </div>
              <div className="field">
                <label htmlFor="new-item-parent">Parent branch</label>
                <select
                  id="new-item-parent"
                  value={dialog.parent}
                  onChange={(event) =>
                    setDialog({ ...dialog, parent: event.target.value })
                  }
                >
                  {branchOptions.map((option) => (
                    <option key={option.path} value={option.path}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
              {error && <p className="error-text">{error}</p>}
              <div className="modal-actions">
                <button type="button" className="btn" onClick={() => setDialog(null)}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={busy || !name.trim()}
                >
                  {busy ? "Creating…" : "Create"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </aside>
  );
}
