import { redirect } from "next/navigation";
import { ProfileWorkspace } from "@/components/ProfileWorkspace";
import { AuthorizationError, requireAuthorizedUser } from "@/lib/auth/authorized-user";

export const dynamic = "force-dynamic";

export default async function ProfileLayout({ children }: { children: React.ReactNode }) {
  let authorized;
  try { authorized = await requireAuthorizedUser(); }
  catch (error) {
    if (error instanceof AuthorizationError && error.status === 403) redirect("/access-denied");
    if (error instanceof AuthorizationError && error.status === 401) redirect("/login");
    redirect("/auth-error");
  }

  return <>
    <ProfileWorkspace
      displayName={authorized.profile.displayName}
      email={authorized.profile.email}
      authenticationMethod={authorized.authUser.app_metadata.provider === "google" ? "Google" : null}
      initialPreferences={authorized.preferences}
      userId={authorized.authUser.id}
    />
    {children}
  </>;
}
