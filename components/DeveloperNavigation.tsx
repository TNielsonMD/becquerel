"use client";
import Link from "next/link";
import { Database, Users, BarChart3, DollarSign, Activity } from "lucide-react";
import { usePathname } from "next/navigation";
import { DATABASE_SECTIONS } from "@/lib/developer-database/navigation";
const groups = [
  {
    label: "Tools",
    items: [
      {
        href: "/developer/members",
        label: "Member Management",
        description: "Users, access and member analytics",
        icon: Users,
      },
      {
        href: "/developer/analytics",
        label: "Analytics",
        description: "Product usage and adoption",
        icon: BarChart3,
      },
    ],
  },
  {
    label: "Database",
    items: DATABASE_SECTIONS.map(([key, label, description]) => ({
      href: `/developer/database/${key}`,
      label,
      description,
      icon: Database,
    })),
  },
  {
    label: "Operations",
    items: [
      {
        href: "/developer/costs",
        label: "Costs",
        description: "Usage spend and unit economics",
        icon: DollarSign,
      },
      {
        href: "/developer/system",
        label: "System",
        description: "Health, latency and failures",
        icon: Activity,
      },
    ],
  },
];
export function DeveloperNavigation() {
  const pathname = usePathname();
  return (
    <nav className="developer-navigation" aria-label="Developer console">
      {groups.map((g) => (
        <section
          className="developer-navigation-group"
          key={g.label}
          aria-label={g.label}
        >
          <h2>{g.label}</h2>
          {g.items.map((item) => {
            const active =
              pathname === item.href || pathname.startsWith(item.href + "/");
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={active ? "active" : ""}
                aria-current={active ? "page" : undefined}
              >
                <Icon size={17} aria-hidden="true" />
                <span>
                  <strong>{item.label}</strong>
                  <small>{item.description}</small>
                </span>
              </Link>
            );
          })}
        </section>
      ))}
    </nav>
  );
}
