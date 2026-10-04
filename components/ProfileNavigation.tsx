"use client";

import Link from "next/link";
import { BookOpen, Settings } from "lucide-react";
import type { MouseEvent } from "react";

export function ProfileNavigation({ active }: { active: "library" | "settings" }) {
  function switchSection(event: MouseEvent<HTMLAnchorElement>, href: string) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    window.history.pushState(null, "", href);
  }
  return <aside className="profile-sidebar" aria-label="Profile sections">
    <Link className={active === "library" ? "active" : ""} aria-current={active === "library" ? "page" : undefined} href="/profile/library" onClick={event => switchSection(event, "/profile/library")}><BookOpen size={17} /> Library</Link>
    <Link className={active === "settings" ? "active" : ""} aria-current={active === "settings" ? "page" : undefined} href="/profile/settings" onClick={event => switchSection(event, "/profile/settings")}><Settings size={17} /> Settings</Link>
  </aside>;
}
