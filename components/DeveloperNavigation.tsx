"use client";

import Link from "next/link";
import { Database, Users } from "lucide-react";
import { usePathname } from "next/navigation";

const items = [
  { href: "/developer/second-look", label: "Second Look", description: "Corpus and taxonomy", icon: Database },
  { href: "/developer/members", label: "Member management", description: "Private beta access", icon: Users },
] as const;

export function DeveloperNavigation() {
  const pathname = usePathname();

  return (
    <nav className="developer-navigation" aria-label="Developer tools">
      <span>Tools</span>
      {items.map((item) => {
        const Icon = item.icon;
        const active = pathname === item.href;
        return (
          <Link className={active ? "active" : ""} href={item.href} aria-current={active ? "page" : undefined} key={item.href}>
            <Icon size={17} aria-hidden="true" />
            <span><strong>{item.label}</strong><small>{item.description}</small></span>
          </Link>
        );
      })}
    </nav>
  );
}
