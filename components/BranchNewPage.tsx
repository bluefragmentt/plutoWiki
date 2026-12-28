"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PlusIcon } from "./icons";

/** Opened from a branch page: creates a page inside that branch. */
export default function BranchNewPage({ branch }: { branch: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function close() {
    setOpen(false);
    setTitle("");
    setError("");
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/pages/create", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: title.trim(), parent: branch }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        slug?: string;
      };
      if (!res.ok || !data.slug) {
        setError(data.error || "Could not create the page");
        return;
      }
      close();
      router.refresh();
      router.push(`/edit/${data.slug}`);
    } catch {
      setError("Could not create the page");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className="btn"
        onClick={() => {
          setTitle("");
          setError("");
          setOpen(true);
        }}
      >
        <PlusIcon size={13} /> New page
      </button>
      {open && (
        <div className="modal-backdrop" onClick={close}>
          <div className="modal" onClick={(event) => event.stopPropagation()}>
            <h3>New page</h3>
            <form onSubmit={submit}>
              <div className="field">
                <label htmlFor="branch-new-page-title">Page title</label>
                <input
                  id="branch-new-page-title"
                  type="text"
                  autoFocus
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") close();
                  }}
                  placeholder="Release notes"
                />
              </div>
              {error && <p className="error-text">{error}</p>}
              <div className="modal-actions">
                <button type="button" className="btn" onClick={close}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={busy || !title.trim()}
                >
                  {busy ? "Creating…" : "Create"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
