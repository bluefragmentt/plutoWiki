"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Page } from "@/lib/types";
import RichText, { type RichTextHandle } from "./RichText";
import SourceEditor from "./SourceEditor";

type Mode = "rich" | "source";

export default function PageEditor({ page }: { page: Page }) {
  const router = useRouter();
  const richRef = useRef<RichTextHandle>(null);
  const [mode, setMode] = useState<Mode>("rich");
  const [markdown, setMarkdown] = useState(page.content);
  const [title, setTitle] = useState(page.title);
  const [tags, setTags] = useState(page.tags.join(", "));
  const [pinned, setPinned] = useState(page.pinned);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<"idle" | "saved" | "error">("idle");
  const [error, setError] = useState("");

  const currentMarkdown = useCallback(() => {
    if (mode === "rich") {
      return richRef.current?.getMarkdown() ?? markdown;
    }
    return markdown;
  }, [mode, markdown]);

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
      const res = await fetch(`/api/pages/${page.slug}`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ content, title, pinned, tags }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Could not save");
      setMarkdown(content);
      setDirty(false);
      setStatus("saved");
      router.refresh();
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }, [currentMarkdown, page.slug, pinned, router, saving, tags, title]);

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
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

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
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={pinned}
            onChange={(event) => {
              setPinned(event.target.checked);
              setDirty(true);
            }}
          />
          <span>Pin as home page</span>
        </label>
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
        <Link
          className="btn"
          href={`/p/${page.slug}`}
          onClick={(event) => {
            if (dirty && !window.confirm("Discard unsaved changes?")) {
              event.preventDefault();
            }
          }}
        >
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
            initial={markdown}
            ref={richRef}
            onChange={() => {
              setDirty(true);
              setStatus("idle");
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
