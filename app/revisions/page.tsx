import { redirect } from "next/navigation";
import { BecquerelApp } from "@/components/BecquerelApp";
import { AuthorizationError, requireAuthorizedUser } from "@/lib/auth/authorized-user";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveLearnTopics } from "@/lib/learn/service";
import { getSuggestedReading } from "@/lib/learn/suggestedReading";
import { canManageRadiopaedia } from "@/lib/radiopaedia/topicMapping";

export const dynamic = "force-dynamic";
export default async function RevisionsPage({ searchParams }: { searchParams: Promise<{ tab?: string; topic?: string }> }) {
  let authorized;
  try { authorized = await requireAuthorizedUser(); }
  catch (error) {
    if (error instanceof AuthorizationError && error.status === 403) redirect("/access-denied");
    if (error instanceof AuthorizationError && error.status === 401) redirect("/login");
    redirect("/auth-error");
  }
  const params = await searchParams;
  const db = createAdminClient();
  const [topicsResult, articlesResult] = await Promise.all([
    db.from("saved_topics").select("topic_key").eq("user_id", authorized.authUser.id),
    db.from("saved_articles").select("source_type,source_id").eq("user_id", authorized.authUser.id),
  ]);
  let initialLearn = null;
  if (params.tab === "learn" && params.topic && authorized.preferences.learnEnabled && authorized.preferences.reviewMode === "full") {
    const resolved = await resolveLearnTopics([params.topic]);
    initialLearn = { ...resolved, suggestedReading: await getSuggestedReading(resolved.topics, 3, await canManageRadiopaedia(authorized.profile.email)) };
  }
  return <BecquerelApp userId={authorized.authUser.id} displayName={authorized.profile.displayName} initialTheme={authorized.preferences.theme} initialOptions={authorized.preferences.options} initialLearnEnabled={authorized.preferences.learnEnabled} initialReviewMode={authorized.preferences.reviewMode} initialTypography={authorized.preferences.typography} initialActiveTab={params.tab === "learn" && authorized.preferences.learnEnabled && authorized.preferences.reviewMode === "full" ? "learn" : "revisions"} initialSavedTopics={(topicsResult.data ?? []).map(row => row.topic_key)} initialSavedArticles={(articlesResult.data ?? []).map(row => `${row.source_type}:${row.source_id}`)} initialLearn={initialLearn} />;
}
