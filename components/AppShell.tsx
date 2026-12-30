"use client";

import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import type { PageTreeNode, PublicSettings, SessionUser } from "@/lib/types";
import Sidebar from "./Sidebar";
import UserMenu from "./UserMenu";
import { MenuIcon } from "./icons";

export default function AppShell({
  settings,
  tree,
  home,
  templates,
  user,
  children,
}: {
  settings: PublicSettings;
  tree: PageTreeNode[];
  home: { slug: string; title: string } | null;
  templates: { slug: string; title: string }[];
  user: SessionUser | null;
  children: ReactNode;
}) {
  // Two separate navigation states: the drawer on small screens, and a
  // collapsed sidebar on wide ones. The same button drives both.
  const [drawer, setDrawer] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    if (!drawer) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawer(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [drawer]);

  function toggleNav() {
    if (window.matchMedia("(max-width: 900px)").matches) {
      setDrawer((value) => !value);
    } else {
      setCollapsed((value) => !value);
    }
  }

  return (
    <div className={`shell ${collapsed ? "nav-collapsed" : ""}`}>
      <header className="topbar">
        <button
          type="button"
          className="icon-btn nav-toggle"
          aria-label="Toggle navigation"
          aria-expanded={!collapsed}
          onClick={toggleNav}
        >
          <MenuIcon />
        </button>
        <div className="topbar-spacer" />
        <UserMenu user={user} />
      </header>
      <div className="shell-body">
        <Sidebar
          settings={settings}
          tree={tree}
          home={home}
          templates={templates}
          canEdit={Boolean(user)}
          open={drawer}
          onNavigate={() => setDrawer(false)}
        />
        <div className="main">
          <main className="content">{children}</main>
        </div>
      </div>
      {drawer && (
        <div
          className="sidebar-backdrop"
          onClick={() => setDrawer(false)}
          aria-hidden="true"
        />
      )}
    </div>
  );
}
