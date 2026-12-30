"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { PageTreeNode, PublicSettings } from "@/lib/types";
import { treeNodeKey } from "@/lib/tree-key";
import { getRecents, type Recent } from "@/lib/client-prefs";
import { confirmLeave } from "@/lib/leave-guard";
import Brand from "./Brand";
import {
  BranchIcon,
  ChevronIcon,
  FileIcon,
  PlusIcon,
  SearchIcon,
} from "./icons";

type SearchHit = { slug: string; title: string; snippet: string };

type Dialog = { type: "page" | "branch"; parent: string };

type DragItem = { kind: "branch" | "page"; id: string };
type DropPosition = "before" | "after" | "inside";
type DropHint = { key: string; position: DropPosition };

const EXPANDED_KEY = "wiki.expanded";
const DRAG_TYPE = "application/x-pluto-item";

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

function parentOf(id: string): string {
  return id.includes("/") ? id.slice(0, id.lastIndexOf("/")) : "";
}

function baseOf(id: string): string {
  return id.includes("/") ? id.slice(id.lastIndexOf("/") + 1) : id;
}

function childrenOf(nodes: PageTreeNode[], parent: string): PageTreeNode[] {
  if (!parent) return nodes;
  for (const node of nodes) {
    if (node.type !== "branch") continue;
    if (node.path === parent) return node.children;
    if (parent.startsWith(node.path + "/")) {
      return childrenOf(node.children, parent);
    }
  }
  return [];
}

function dropPositionFor(event: React.DragEvent, allowInside: boolean): DropPosition {
  const rect = event.currentTarget.getBoundingClientRect();
  const y = event.clientY - rect.top;
  if (allowInside) {
    if (y < rect.height * 0.3) return "before";
    if (y > rect.height * 0.7) return "after";
    return "inside";
  }
  return y < rect.height / 2 ? "before" : "after";
}

export default function Sidebar({
  settings,
  tree,
  home,
  templates,
  canEdit,
  open,
  onNavigate,
}: {
  settings: PublicSettings;
  tree: PageTreeNode[];
  home: { slug: string; title: string } | null;
  templates: { slug: string; title: string }[];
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
  const [template, setTemplate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [dropHint, setDropHint] = useState<DropHint | null>(null);
  const dragItem = useRef<DragItem | null>(null);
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

  function startDrag(event: React.DragEvent, item: DragItem) {
    dragItem.current = item;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData(DRAG_TYPE, JSON.stringify(item));
    event.dataTransfer.setData("text/plain", item.id);
  }

  function readDragItem(event: React.DragEvent): DragItem | null {
    try {
      const raw = event.dataTransfer.getData(DRAG_TYPE);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<DragItem>;
        if (
          (parsed.kind === "branch" || parsed.kind === "page") &&
          typeof parsed.id === "string" &&
          parsed.id
        ) {
          return { kind: parsed.kind, id: parsed.id };
        }
      }
    } catch {
      // fall back to the ref below
    }
    return dragItem.current;
  }

  function endDrag() {
    dragItem.current = null;
    setDropHint(null);
  }

  async function moveItem(
    item: DragItem,
    targetParent: string,
    targetKey?: string,
    position?: DropPosition,
  ) {
    try {
      if (
        item.kind === "branch" &&
        (targetParent === item.id || targetParent.startsWith(item.id + "/"))
      ) {
        return;
      }
      const sourceParent = parentOf(item.id);
      let newId = item.id;
      if (targetParent !== sourceParent) {
        const data = await call("/api/move", {
          from: item.id,
          to: targetParent || baseOf(item.id),
        });
        newId =
          data.path ??
          (targetParent ? `${targetParent}/${baseOf(item.id)}` : baseOf(item.id));
        if (
          currentSlug &&
          (currentSlug === item.id || currentSlug.startsWith(item.id + "/"))
        ) {
          const suffix = currentSlug.slice(item.id.length);
          if (confirmLeave()) router.push(`/p/${newId}${suffix}`);
        }
      }
      const movedKey = `${item.kind}:${newId}`;
      const siblings = childrenOf(tree, targetParent)
        .map(treeNodeKey)
        .filter(
          (key) =>
            !(targetParent === sourceParent && key === `${item.kind}:${item.id}`),
        );
      let index = siblings.length;
      if (targetKey && position !== "inside") {
        const targetIndex = siblings.indexOf(targetKey);
        if (targetIndex !== -1) index = targetIndex + (position === "after" ? 1 : 0);
      }
      if (!siblings.includes(movedKey)) siblings.splice(index, 0, movedKey);
      await call("/api/sidebar-order", { parent: targetParent, order: siblings });
      router.refresh();
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Could not move that item");
    } finally {
      dragItem.current = null;
    }
  }

  function onRowDragOver(event: React.DragEvent, node: PageTreeNode) {
    if (!dragItem.current) return;
    event.preventDefault();
    event.stopPropagation();
    const key = treeNodeKey(node);
    if (`${dragItem.current.kind}:${dragItem.current.id}` === key) {
      setDropHint(null);
      return;
    }
    event.dataTransfer.dropEffect = "move";
    const position = dropPositionFor(event, node.type === "branch");
    setDropHint((previous) =>
      previous?.key === key && previous.position === position
        ? previous
        : { key, position },
    );
  }

  function onRowDragLeave(event: React.DragEvent, key: string) {
    const next = event.relatedTarget as Node | null;
    if (next && event.currentTarget.contains(next)) return;
    setDropHint((previous) => (previous?.key === key ? null : previous));
  }

  function onRowDrop(event: React.DragEvent, node: PageTreeNode) {
    event.preventDefault();
    event.stopPropagation();
    const item = readDragItem(event);
    setDropHint(null);
    if (!item) return;
    const key = treeNodeKey(node);
    if (`${item.kind}:${item.id}` === key) return;
    const position = dropPositionFor(event, node.type === "branch");
    const targetParent =
      position === "inside" && node.type === "branch"
        ? node.path
        : parentOf(node.type === "branch" ? node.path : node.slug);
    const targetKey = position === "inside" ? undefined : key;
    void moveItem(item, targetParent, targetKey, position);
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
          template: template || undefined,
        });
        setDialog(null);
        setName("");
        setTemplate("");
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
  const recentEntries = recents.filter((entry) => entry.slug !== home?.slug);

  function renderNodes(nodes: PageTreeNode[], depth: number): React.ReactNode {
    return nodes.map((node) => {
      const indent = 6 + depth * 13;
      const key = treeNodeKey(node);
      const hint = dropHint?.key === key ? dropHint : null;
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
                hint?.position === "inside" ? "drop-target" : "",
                hint?.position === "before" ? "drop-before" : "",
                hint?.position === "after" ? "drop-after" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              style={{ paddingLeft: indent }}
              draggable
              onDragStart={(event) =>
                startDrag(event, { kind: "branch", id: node.path })
              }
              onDragOver={(event) => onRowDragOver(event, node)}
              onDragLeave={(event) => onRowDragLeave(event, key)}
              onDrop={(event) => onRowDrop(event, node)}
              onDragEnd={endDrag}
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
              <span className="tree-icon">
                <BranchIcon size={14} />
              </span>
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
                  aria-label={`New page inside ${node.name}`}
                  title="New page inside"
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    setMenuFor(null);
                    setName("");
                    setTemplate("");
                    setError("");
                    setDialog({ type: "page", parent: node.path });
                  }}
                >
                  +
                </button>
              )}
              {canEdit && (
                <button
                  type="button"
                  className="row-menu-btn"
                  aria-label={`Actions for ${node.name}`}
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    setMenuFor(menuFor === node.path ? null : node.path);
                  }}
                >
                  ⋯
                </button>
              )}
              {menuFor === node.path && (
                <div className="row-menu" onClick={(event) => event.stopPropagation()}>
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
            className={[
              "tree-row",
              active ? "active" : "",
              hint?.position === "before" ? "drop-before" : "",
              hint?.position === "after" ? "drop-after" : "",
            ]
              .filter(Boolean)
              .join(" ")}
            style={{ paddingLeft: indent }}
            draggable
            title={node.slug}
            onDragStart={(event) => {
              event.stopPropagation();
              startDrag(event, { kind: "page", id: node.slug });
            }}
            onDragOver={(event) => onRowDragOver(event, node)}
            onDragLeave={(event) => onRowDragLeave(event, key)}
            onDrop={(event) => onRowDrop(event, node)}
            onDragEnd={endDrag}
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
              setTemplate("");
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
        <div
          className="tree-root"
          onDragOver={(event) => {
            if (!dragItem.current) return;
            event.preventDefault();
            setDropHint(null);
          }}
          onDrop={(event) => {
            event.preventDefault();
            const item = readDragItem(event);
            setDropHint(null);
            if (!item) return;
            void moveItem(item, "", undefined, "after");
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
          {recentEntries.map((entry) => (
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
              setTemplate("");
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
              {dialog.type === "page" && (
                <div className="field">
                  <label htmlFor="new-item-template">Template</label>
                  <select
                    id="new-item-template"
                    value={template}
                    onChange={(event) => setTemplate(event.target.value)}
                  >
                    <option value="">Blank page</option>
                    {templates.map((item) => (
                      <option key={item.slug} value={item.slug}>
                        {item.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}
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
