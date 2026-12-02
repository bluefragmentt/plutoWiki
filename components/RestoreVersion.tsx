"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function RestoreVersion({
  slug,
  sha,
}: {
  slug: string;
  sha: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function restore() {
    if (!window.confirm("Replace the current page with this version?")) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/history/restore", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slug, sha }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Could not restore this version");
      router.push(`/p/${slug}`);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not restore this version",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="history-restore">
      <button
        type="button"
        className="btn"
        disabled={busy}
        onClick={() => void restore()}
      >
        {busy ? "Restoring…" : "Restore this version"}
      </button>
      {error && <span className="error-text">{error}</span>}
    </div>
  );
}
