"use client";

import Link from "next/link";
import { Database, Users, BarChart3, DollarSign, Activity } from "lucide-react";
import { usePathname } from "next/navigation";

const items = [
  { href: "/developer/second-look", label: "Second Look", description: "Corpus and taxonomy", icon: Database },
  { href: "/developer/members", label: "Member management", description: "Private beta access", icon: Users },
  { href: "/developer/analytics", label: "Analytics", description: "Product usage and retention", icon: BarChart3 },
  { href: "/developer/costs", label: "Costs", description: "Usage spend and unit economics", icon: DollarSign },
  { href: "/developer/system", label: "System", description: "Health, latency and failures", icon: Activity },
] as const;

export function DeveloperNavigation() {
  const pathname = usePathname();

  return (
    <nav className="developer-navigation" aria-label="Developer tools">
      <span>Tools</span>
      {items.map((item) => {
        const Icon = item.icon;
        const active = pathname === item.href || pathname.startsWith(item.href + "/");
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
