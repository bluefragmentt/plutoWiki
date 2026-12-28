"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { SessionUser } from "@/lib/types";
import Avatar from "./Avatar";

export default function ProfileEditor({
  user,
  provider,
}: {
  user: SessionUser;
  provider: "credentials" | "oidc";
}) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [username, setUsername] = useState(user.username ?? "");
  const [name, setName] = useState(user.name);
  const [avatar, setAvatar] = useState(user.avatar);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");
  const [saved, setSaved] = useState(false);

  async function upload(file: File) {
    setUploading(true);
    setProblem("");
    setSaved(false);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("kind", "avatar");
      const res = await fetch("/api/upload", { method: "POST", body: form });
      const data = (await res.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
      };
      if (!res.ok || !data.url) {
        setProblem(data.error || "Upload failed");
        return;
      }
      setAvatar(data.url);
    } catch {
      setProblem("Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function save() {
    setSaving(true);
    setProblem("");
    setSaved(false);
    try {
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name,
          avatar,
          ...(provider === "credentials" ? { username } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setProblem(data.error || "Could not save");
        return;
      }
      setSaved(true);
      router.refresh();
    } catch {
      setProblem("Could not save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="profile-card">
      <div className="profile-photo">
        <Avatar name={name || user.name} src={avatar} size={84} />
        <div className="profile-photo-actions">
          <button
            type="button"
            className="btn"
            disabled={uploading}
            onClick={() => fileInput.current?.click()}
          >
            {uploading ? "Uploading…" : avatar ? "Change photo" : "Upload photo"}
          </button>
          {avatar && (
            <button
              type="button"
              className="btn"
              disabled={uploading}
              onClick={() => {
                setAvatar("");
                setSaved(false);
              }}
            >
              Remove photo
            </button>
          )}
          <span className="profile-hint">
            PNG, JPG, GIF or WebP up to 8 MB. Cropped to a small square.
          </span>
        </div>
        <input
          ref={fileInput}
          type="file"
          accept="image/png,image/jpeg,image/gif,image/webp,image/avif"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void upload(file);
            event.target.value = "";
          }}
        />
      </div>

      <div className="field">
        <label htmlFor="profile-name">Display name</label>
        <input
          id="profile-name"
          type="text"
          maxLength={80}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setSaved(false);
          }}
        />
      </div>

      {provider === "credentials" ? (
        <div className="field">
          <label htmlFor="profile-username">Username</label>
          <input
            id="profile-username"
            type="text"
            maxLength={32}
            value={username}
            onChange={(event) => {
              setUsername(event.target.value);
              setSaved(false);
            }}
          />
          <p className="profile-hint">
            You sign in with this. Three to 32 letters, numbers, dots, dashes or
            underscores. Pages keep their author after a rename.
          </p>
        </div>
      ) : (
        <p className="profile-account">
          Your username comes from your identity provider.
        </p>
      )}

      <p className="profile-account">
        {user.role === "admin" ? "Administrator" : "Member"}
        {user.email ? ` · ${user.email}` : ""}
      </p>

      {problem && <p className="error-text">{problem}</p>}

      <div className="profile-actions">
        {saved && <span className="profile-saved">Saved</span>}
        <button
          type="button"
          className="btn btn-primary"
          disabled={saving || !name.trim()}
          onClick={() => void save()}
        >
          {saving ? "Saving…" : "Save profile"}
        </button>
      </div>

      <p className="profile-hint">
        Your photo and name appear on the pages you create.{" "}
        <Link href={`/u/${encodeURIComponent(username || user.id)}`}>
          View your public profile
        </Link>
      </p>
    </div>
  );
}
