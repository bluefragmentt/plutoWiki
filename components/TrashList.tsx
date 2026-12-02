"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { TrashEntry } from "@/lib/trash";

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toISOString().slice(0, 16).replace("T", " ");
}

type Reply = { error?: string; restored?: number; skipped?: number };

function restoreNote(data: Reply): string {
  const restored = data.restored ?? 0;
  const skipped = data.skipped ?? 0;
  if (skipped === 0) return "";
  return `Restored ${restored} ${restored === 1 ? "file" : "files"}; ${skipped} already existed and ${
    skipped === 1 ? "was" : "were"
  } left as ${skipped === 1 ? "it is" : "they are"}.`;
}

export default function TrashList({
  entries,
  admin,
}: {
  entries: TrashEntry[];
  admin: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  async function post(url: string, body?: unknown): Promise<Reply> {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as Reply;
    if (!res.ok) throw new Error(data.error || "Could not update the trash");
    return data;
  }

  async function run(id: string, action: "restore" | "purge") {
    if (
      action === "purge" &&
      !window.confirm(
        "Delete this permanently? It leaves the trash, though earlier versions stay in the page history repository.",
      )
    ) {
      return;
    }
    setBusy(id);
    setError("");
    setNote("");
    try {
      const data = await post(`/api/trash/${action}`, { id });
      if (action === "restore") setNote(restoreNote(data));
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not update the trash",
      );
    } finally {
      setBusy("");
    }
  }

  async function empty() {
    if (
      !window.confirm(
        "Empty the trash? Every deleted page leaves for good, though earlier versions stay in the page history repository.",
      )
    ) {
      return;
    }
    setBusy("empty");
    setError("");
    setNote("");
    try {
      await post("/api/trash/empty");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not empty the trash",
      );
    } finally {
      setBusy("");
    }
  }

  return (
    <>
      {error && <p className="error-text">{error}</p>}
      {note && <p className="trash-note">{note}</p>}
      {admin && (
        <div className="trash-toolbar">
          <button
            type="button"
            className="btn btn-danger"
            disabled={busy !== ""}
            onClick={() => void empty()}
          >
            Empty trash
          </button>
        </div>
      )}
      <ul className="trash-list">
        {entries.map((entry) => (
          <li key={entry.id}>
            <div className="trash-item">
              <strong>{entry.slug}</strong>
              <span className="trash-meta">
                {entry.kind} · deleted {formatDate(entry.deletedAt)}
                {entry.deletedBy ? ` by ${entry.deletedBy}` : ""}
              </span>
            </div>
            <div className="trash-actions">
              <button
                type="button"
                className="btn"
                disabled={busy === entry.id}
                onClick={() => void run(entry.id, "restore")}
              >
                Restore
              </button>
              {admin && (
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={busy === entry.id}
                  onClick={() => void run(entry.id, "purge")}
                >
                  Delete permanently
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
