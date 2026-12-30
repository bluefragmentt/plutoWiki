"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Page } from "@/lib/types";
import { setLeaveGuard } from "@/lib/leave-guard";
import RichText, { type RichTextHandle } from "./RichText";
import SourceEditor from "./SourceEditor";

type Mode = "rich" | "source";

type Draft = {
  title: string;
  content: string;
  tags: string;
  pinned: boolean;
  template: boolean;
  savedAt: string;
};

const DRAFT_PREFIX = "pluto-wiki:draft:";
const DRAFT_DELAY_MS = 400;
const LEAVE_MESSAGE =
  "You have unsaved changes. Leave this page? Your changes are kept as a draft.";

function readDraft(key: string): Draft | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<Draft>;
    if (
      typeof value.title !== "string" ||
      typeof value.content !== "string" ||
      typeof value.tags !== "string" ||
      typeof value.pinned !== "boolean" ||
      (value.template !== undefined && typeof value.template !== "boolean") ||
      typeof value.savedAt !== "string"
    ) {
      return null;
    }
    return { ...(value as Draft), template: value.template === true };
  } catch {
    return null;
  }
}

function writeDraft(key: string, draft: Draft) {
  try {
    window.localStorage.setItem(key, JSON.stringify(draft));
  } catch {
    // A full or disabled storage must not stop editing.
  }
}

function clearStoredDraft(key: string) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

function draftTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "an earlier visit";
  return date.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function PageEditor({
  page,
  homeSlug,
}: {
  page: Page;
  homeSlug: string;
}) {
  const router = useRouter();
  const richRef = useRef<RichTextHandle>(null);
  const draftKey = `${DRAFT_PREFIX}${page.slug}`;
  const isExplicitHome = Boolean(homeSlug);
  const isHome = isExplicitHome && page.slug === homeSlug;
  const showPin = !isExplicitHome || isHome;
  const showTemplate = !isHome;
  const initialPinned = page.pinned || isHome;
  const [mode, setMode] = useState<Mode>("rich");
  const [markdown, setMarkdown] = useState(page.content);
  const [title, setTitle] = useState(page.title);
  const [tags, setTags] = useState(page.tags.join(", "));
  const [pinned, setPinned] = useState(initialPinned);
  const [isTemplate, setIsTemplate] = useState(page.template);
  const [dirty, setDirty] = useState(false);
  const [revision, setRevision] = useState(0);
  const [pendingDraft, setPendingDraft] = useState<Draft | null>(null);
  const [editorKey, setEditorKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<"idle" | "saved" | "error">("idle");
  const [error, setError] = useState("");

  // Offer a draft left from an earlier visit, unless it matches the page.
  useEffect(() => {
    const draft = readDraft(draftKey);
    if (!draft) return;
    const unchanged =
      draft.title === page.title &&
      draft.content === page.content &&
      draft.tags === page.tags.join(", ") &&
      draft.pinned === initialPinned &&
      draft.template === page.template;
    if (unchanged) {
      clearStoredDraft(draftKey);
      return;
    }
    setPendingDraft(draft);
    // The saved page comes from the server when the editor opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey]);

  const currentMarkdown = useCallback(() => {
    if (mode === "rich") {
      return richRef.current?.getMarkdown() ?? markdown;
    }
    return markdown;
  }, [mode, markdown]);

  const flushDraft = useCallback(() => {
    if (!dirty || pendingDraft) return;
    writeDraft(draftKey, {
      title,
      tags,
      pinned,
      template: isTemplate,
      content: currentMarkdown(),
      savedAt: new Date().toISOString(),
    });
  }, [
    currentMarkdown,
    dirty,
    draftKey,
    isTemplate,
    pendingDraft,
    pinned,
    tags,
    title,
  ]);

  // Keep the draft current while editing. The wait avoids a write per key.
  useEffect(() => {
    if (!dirty || pendingDraft) return;
    const timer = setTimeout(flushDraft, DRAFT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [dirty, flushDraft, pendingDraft, revision]);

  const allowLeave = useCallback(() => {
    if (!dirty) return true;
    if (!window.confirm(LEAVE_MESSAGE)) return false;
    flushDraft();
    return true;
  }, [dirty, flushDraft]);

  useEffect(() => {
    setLeaveGuard(allowLeave);
    return () => setLeaveGuard(null);
  }, [allowLeave]);

  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (!dirty || event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor =
        event.target instanceof Element
          ? event.target.closest<HTMLAnchorElement>("a[href]")
          : null;
      if (!anchor || (anchor.target && anchor.target !== "_self")) return;
      const href = anchor.getAttribute("href") || "";
      if (!href || href.startsWith("#")) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (
        url.pathname === window.location.pathname &&
        url.search === window.location.search
      ) {
        return;
      }
      if (!allowLeave()) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [allowLeave, dirty]);

  const toggleMode = useCallback(() => {
    if (mode === "rich") {
      setMarkdown(richRef.current?.getMarkdown() ?? markdown);
      setMode("source");
    } else {
      setMode("rich");
    }
    setStatus("idle");
  }, [mode, markdown]);

  const save = useCallback(async () => {
    if (saving) return;
    setSaving(true);
    setStatus("idle");
    setError("");
    try {
      const content = currentMarkdown();
      const nextPinned = showPin ? pinned : false;
      const res = await fetch(`/api/pages/${page.slug}`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          content,
          title,
          tags,
          pinned: nextPinned,
          template: nextPinned ? false : isHome ? false : isTemplate,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Could not save");
      setMarkdown(content);
      clearStoredDraft(draftKey);
      setPendingDraft(null);
      setDirty(false);
      setStatus("saved");
      router.refresh();
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }, [
    currentMarkdown,
    draftKey,
    isHome,
    isTemplate,
    page.slug,
    pinned,
    router,
    saving,
    showPin,
    tags,
    title,
  ]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey)) return;
      const key = event.key.toLowerCase();
      if (key === "s") {
        event.preventDefault();
        void save();
      } else if (key === "e") {
        event.preventDefault();
        toggleMode();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [save, toggleMode]);

  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      flushDraft();
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty, flushDraft]);

  function restoreDraft() {
    if (!pendingDraft) return;
    setTitle(pendingDraft.title);
    setTags(pendingDraft.tags);
    setPinned(pendingDraft.pinned);
    setIsTemplate(pendingDraft.template);
    setMarkdown(pendingDraft.content);
    if (mode === "rich") setEditorKey((value) => value + 1);
    setPendingDraft(null);
    setDirty(true);
    setStatus("idle");
  }

  function discardDraft() {
    clearStoredDraft(draftKey);
    setPendingDraft(null);
  }

  async function remove() {
    if (
      !window.confirm(
        `Delete "${title}"? It moves to Deleted pages, where you can restore it.`,
      )
    )
      return;
    const res = await fetch(`/api/pages/${page.slug}`, { method: "DELETE" });
    if (!res.ok) {
      setError("Could not delete this page");
      return;
    }
    clearStoredDraft(draftKey);
    setDirty(false);
    router.push("/");
    router.refresh();
  }

  const updated = new Date(page.updated);
  const updatedLabel = Number.isNaN(updated.getTime())
    ? page.updated
    : updated.toISOString().slice(0, 10);

  return (
    <div className="editor">
      <div className="breadcrumbs">
        <span>{page.slug.includes("/") ? page.slug.slice(0, page.slug.lastIndexOf("/")) : "root"}</span>
        <span className="sep">/</span>
        <span>editing</span>
      </div>

      {pendingDraft && (
        <div className="editor-draft" role="status">
          <span>Unsaved draft from {draftTime(pendingDraft.savedAt)}.</span>
          <button type="button" className="btn btn-primary" onClick={restoreDraft}>
            Restore draft
          </button>
          <button type="button" className="btn" onClick={discardDraft}>
            Discard
          </button>
        </div>
      )}

      <input
        className="editor-title"
        value={title}
        aria-label="Page title"
        onChange={(event) => {
          setTitle(event.target.value);
          setDirty(true);
        }}
      />

      <div className="editor-meta">
        <div className="field">
          <label htmlFor="page-tags">Tags</label>
          <input
            id="page-tags"
            type="text"
            value={tags}
            placeholder="guides, editing"
            onChange={(event) => {
              setTags(event.target.value);
              setDirty(true);
            }}
          />
        </div>
        {showPin && (
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={pinned}
              onChange={(event) => {
                const checked = event.target.checked;
                setPinned(checked);
                if (checked) setIsTemplate(false);
                setDirty(true);
              }}
            />
            <span>Pin as home page</span>
          </label>
        )}
        {showTemplate && (
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={isTemplate}
              onChange={(event) => {
                const checked = event.target.checked;
                setIsTemplate(checked);
                if (checked) setPinned(false);
                setDirty(true);
              }}
            />
            <span>Template page</span>
          </label>
        )}
      </div>

      <div className="editor-bar">
        <div className="segmented" role="group" aria-label="Editor mode">
          <button
            type="button"
            className={mode === "rich" ? "active" : ""}
            onClick={() => {
              if (mode !== "rich") toggleMode();
            }}
          >
            Rich text
          </button>
          <button
            type="button"
            className={mode === "source" ? "active" : ""}
            onClick={() => {
              if (mode !== "source") toggleMode();
            }}
          >
            Markdown
          </button>
        </div>
        <div className="spacer" />
        {dirty && <span className="chip">Unsaved changes</span>}
        {status === "saved" && <span className="success-text">Saved</span>}
        {status === "error" && <span className="error-text">{error}</span>}
        <Link className="btn" href={`/p/${page.slug}`}>
          View
        </Link>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => void save()}
          disabled={saving}
        >
          {saving ? "Saving…" : "Save"}
        </button>
      </div>

      <div className="editor-surface">
        {mode === "rich" ? (
          <RichText
            key={editorKey}
            initial={markdown}
            ref={richRef}
            onChange={() => {
              setDirty(true);
              setStatus("idle");
              setRevision((value) => value + 1);
            }}
          />
        ) : (
          <SourceEditor
            value={markdown}
            onChange={(value) => {
              setMarkdown(value);
              setDirty(true);
              setStatus("idle");
            }}
          />
        )}
      </div>

      <div className="editor-footer">
        <span>
          {page.slug}.md · updated {updatedLabel}
        </span>
        <div className="spacer" style={{ flex: 1 }} />
        <button type="button" className="btn btn-danger" onClick={() => void remove()}>
          Delete page
        </button>
      </div>
    </div>
  );
}
