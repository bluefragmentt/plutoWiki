"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function BranchDescription({
  path,
  initial,
  canEdit,
}: {
  path: string;
  initial: string;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [text, setText] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/branch", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ path, description: draft }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        description?: string;
      };
      if (!res.ok) {
        setError(data.error || "Could not save the description");
        return;
      }
      setText(data.description ?? draft.trim());
      setEditing(false);
      router.refresh();
    } catch {
      setError("Could not save the description");
    } finally {
      setBusy(false);
    }
  }

  if (!canEdit && !text) return null;

  return (
    <div className="branch-description">
      {editing ? (
        <>
          <textarea
            value={draft}
            rows={3}
            maxLength={600}
            autoFocus
            aria-label="Branch description"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                setDraft(text);
                setEditing(false);
              }
            }}
          />
          {error && <p className="error-text">{error}</p>}
          <div className="branch-description-actions">
            <button
              type="button"
              className="btn"
              onClick={() => {
                setDraft(text);
                setEditing(false);
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void save()}
              disabled={busy}
            >
              {busy ? "Saving…" : "Save"}
            </button>
          </div>
        </>
      ) : (
        <>
          {text ? <p>{text}</p> : <p className="empty-text">This branch has no description yet.</p>}
          {canEdit && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                setDraft(text);
                setEditing(true);
              }}
            >
              {text ? "Edit description" : "Add a description"}
            </button>
          )}
        </>
      )}
    </div>
  );
}
