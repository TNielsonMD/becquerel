import { PrivilegedSessionProvider } from "@/lib/developer-database/browser-session";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { DeveloperNavigation } from "@/components/DeveloperNavigation";
import { AuthorizationError, requireAuthorizedUser } from "@/lib/auth/authorized-user";
import { canManageSecondLookCatalog } from "@/lib/second-look/catalog";

export const dynamic = "force-dynamic";

export default async function DeveloperLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  let user;
  try {
    user = await requireAuthorizedUser();
  } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401) redirect("/login");
    if (error instanceof AuthorizationError && error.status === 403) redirect("/access-denied");
    redirect("/auth-error");
  }
  if (!await canManageSecondLookCatalog(user.profile.email)) notFound();

  return (
    <div className="developer-shell">
      <aside className="developer-sidebar">
        <Link className="developer-brand" href="/developer/database/overview">
          <Image src="/brand/becquerel-mark.png" width={30} height={30} alt="" priority />
          <span><strong>BECQUEREL</strong><small>Developer</small></span>
        </Link>
        <DeveloperNavigation />
        <div className="developer-sidebar-footer">
          <span>{user.profile.displayName}</span>
          <Link href="/revisions"><ArrowLeft size={14} aria-hidden="true" /> Return to app</Link>
        </div>
      </aside>
      <div className="developer-main"><PrivilegedSessionProvider userId={user.authUser.id}>{children}</PrivilegedSessionProvider></div>
    </div>
  );
}

