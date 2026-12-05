"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { signOut } from "next-auth/react";
import type { SessionUser } from "@/lib/types";
import { openHomeOnStart, setOpenHomeOnStart } from "@/lib/client-prefs";
import Avatar from "./Avatar";
import { GearIcon } from "./icons";

export default function UserMenu({ user }: { user: SessionUser | null }) {
  const [open, setOpen] = useState(false);
  const [homeFirst, setHomeFirst] = useState(true);
  const [signingOut, setSigningOut] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setHomeFirst(openHomeOnStart());
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (!wrap.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!user) {
    return (
      <Link className="btn" href="/login">
        Sign in
      </Link>
    );
  }

  return (
    <div className="user-menu" ref={wrap}>
      <button
        type="button"
        className="user-chip"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <Avatar name={user.name} src={user.avatar} size={24} />
        <span className="user-name">{user.name}</span>
      </button>
      {open && (
        <div className="menu-pop" role="menu">
          <div className="menu-head">
            <strong>{user.name}</strong>
            <span>
              {user.username ? `@${user.username}` : user.email ?? "Signed in"}
              {user.role === "admin" ? " · admin" : ""}
            </span>
          </div>
          <label className="menu-check">
            <input
              type="checkbox"
              checked={homeFirst}
              onChange={(event) => {
                setHomeFirst(event.target.checked);
                setOpenHomeOnStart(event.target.checked);
              }}
            />
            Open home page on start
          </label>
          <Link className="menu-item" href="/profile" onClick={() => setOpen(false)}>
            Your profile
          </Link>
          {user.role === "admin" && (
            <Link className="menu-item" href="/settings" onClick={() => setOpen(false)}>
              <GearIcon size={14} /> Settings
            </Link>
          )}
          <Link className="menu-item" href="/trash" onClick={() => setOpen(false)}>
            Deleted pages
          </Link>
          <button
            type="button"
            className="menu-item"
            disabled={signingOut}
            onClick={async () => {
              setSigningOut(true);
              await signOut({ redirectTo: "/login" });
            }}
          >
            {signingOut ? "Signing out…" : "Sign out"}
          </button>
        </div>
      )}
    </div>
  );
}
