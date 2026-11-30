"use client";

import { useRef, useState } from "react";

export function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const hex = /^#[0-9a-fA-F]{6}$/.test(value) ? value : "#000000";
  return (
    <div className="field">
      <label>{label}</label>
      <div className="color-field">
        <input
          type="color"
          value={hex}
          aria-label={`${label} colour picker`}
          onChange={(event) => onChange(event.target.value)}
        />
        <input
          type="text"
          value={value}
          aria-label={label}
          onChange={(event) => onChange(event.target.value)}
        />
      </div>
    </div>
  );
}

export function ImageField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function upload(file: File) {
    setBusy(true);
    setProblem("");
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("kind", "branding");
      const res = await fetch("/api/upload", { method: "POST", body: form });
      const data = (await res.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
      };
      if (!res.ok || !data.url) {
        setProblem(data.error || "Upload failed");
        return;
      }
      onChange(data.url);
    } catch {
      setProblem("Upload failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="field">
      <label>{label}</label>
      <div className="upload-row">
        <input
          type="text"
          value={value}
          placeholder="https://…"
          onChange={(event) => onChange(event.target.value)}
        />
        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
        >
          {busy ? "…" : "Upload"}
        </button>
        {value && (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="logo-preview" src={value} alt="" />
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void upload(file);
          event.target.value = "";
        }}
      />
      {problem && <span className="error-text">{problem}</span>}
    </div>
  );
}
