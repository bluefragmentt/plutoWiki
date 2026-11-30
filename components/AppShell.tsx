"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import type { PageTreeNode, PublicSettings, SessionUser } from "@/lib/types";
import Sidebar from "./Sidebar";
import UserMenu from "./UserMenu";
import { MenuIcon } from "./icons";

export default function AppShell({
  settings,
  tree,
  home,
  user,
  children,
}: {
  settings: PublicSettings;
  tree: PageTreeNode[];
  home: { slug: string; title: string } | null;
  user: SessionUser | null;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="shell">
      <Sidebar
        settings={settings}
        tree={tree}
        home={home}
        canEdit={Boolean(user)}
        open={open}
        onNavigate={() => setOpen(false)}
      />
      <div className="main">
        <header className="topbar">
          <button
            type="button"
            className="icon-btn mobile-only"
            aria-label="Toggle navigation"
            onClick={() => setOpen((value) => !value)}
          >
            <MenuIcon />
          </button>
          <div className="topbar-spacer" />
          <UserMenu user={user} />
        </header>
        <main className="content">{children}</main>
      </div>
      {open && (
        <div
          className="sidebar-backdrop"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      )}
    </div>
  );
}
