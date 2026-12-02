"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { TrashEntry } from "@/lib/trash";

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toISOString().slice(0, 16).replace("T", " ");
}

export default function TrashList({ entries }: { entries: TrashEntry[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  async function run(id: string, action: "restore" | "purge") {
    if (
      action === "purge" &&
      !window.confirm("Delete this permanently? This cannot be undone.")
    ) {
      return;
    }
    setBusy(id);
    setError("");
    try {
      const res = await fetch(`/api/trash/${action}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Could not update the trash");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not update the trash",
      );
    } finally {
      setBusy("");
    }
  }

  return (
    <>
      {error && <p className="error-text">{error}</p>}
      <ul className="trash-list">
        {entries.map((entry) => (
          <li key={entry.id}>
            <div className="trash-item">
              <strong>{entry.title}</strong>
              <span className="trash-meta">
                {entry.kind} · {entry.slug} · deleted{" "}
                {formatDate(entry.deletedAt)}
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
              <button
                type="button"
                className="btn btn-danger"
                disabled={busy === entry.id}
                onClick={() => void run(entry.id, "purge")}
              >
                Delete forever
              </button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
