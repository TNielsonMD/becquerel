import { redirect } from "next/navigation";
import { ProfileWorkspace } from "@/components/ProfileWorkspace";
import { AuthorizationError, requireAuthorizedUser } from "@/lib/auth/authorized-user";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export default async function ProfileLayout({ children }: { children: React.ReactNode }) {
  let authorized;
  try { authorized = await requireAuthorizedUser(); }
  catch (error) {
    if (error instanceof AuthorizationError && error.status === 403) redirect("/access-denied");
    if (error instanceof AuthorizationError && error.status === 401) redirect("/login");
    redirect("/auth-error");
  }

  const db = createAdminClient();
  const [topicsResult, articlesResult] = await Promise.all([
    db.from("saved_topics").select("id,topic_key,title,description,icon_key,source,saved_at").eq("user_id", authorized.authUser.id).order("saved_at", { ascending: false }),
    db.from("saved_articles").select("id,source_type,source_id,external_title,external_summary,external_publication_year,external_url,external_doi,external_journal,created_at,radiographics_articles(id,title,generated_summary,publication_year,rsna_url)").eq("user_id", authorized.authUser.id).order("created_at", { ascending: false }),
  ]);

  return <>
    <ProfileWorkspace
      displayName={authorized.profile.displayName}
      email={authorized.profile.email}
      authenticationMethod={authorized.authUser.app_metadata.provider === "google" ? "Google" : null}
      initialPreferences={authorized.preferences}
      topics={topicsResult.data ?? []}
      articles={articlesResult.data ?? []}
      loadError={Boolean(topicsResult.error || articlesResult.error)}
    />
    {children}
  </>;
}
