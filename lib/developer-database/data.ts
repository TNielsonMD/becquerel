import "server-only";
import { notFound } from "next/navigation";
import { requireAuthorizedUser } from "@/lib/auth/authorized-user";
import { canManageSecondLookCatalog } from "@/lib/second-look/catalog";
import { createAdminClient } from "@/lib/supabase/admin";
import { CanonicalTopicSchema } from "@/lib/ai/schemas/learn";
import { buildCatalog } from "./catalog";
import { readRecords } from "./repository";

export async function requireDatabaseDeveloper() {
  const user = await requireAuthorizedUser();
  if (!(await canManageSecondLookCatalog(user.profile.email))) notFound();
  return user;
}
export async function loadDatabase() {
  await requireDatabaseDeveloper();
  try {
    return buildCatalog(await readRecords());
  } catch {
    return null;
  }
}
export async function articleDetail(id: string) {
  await requireDatabaseDeveloper();
  const { data, error } = await createAdminClient()
    .from("radiographics_articles")
    .select(
      "title,journal,authors,publication_year,volume,issue,pages,doi,abstract",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Article details are temporarily unavailable.");
  return data;
}
export async function topicDetail(key: string) {
  await requireDatabaseDeveloper();
  const { data, error } = await createAdminClient()
    .from("knowledge_topics")
    .select("topic_key,title,content")
    .eq("topic_key", key)
    .maybeSingle();
  if (error) throw new Error("Topic details are temporarily unavailable.");
  if (!data) return null;
  const parsed = CanonicalTopicSchema.strict().safeParse({
    topicKey: data.topic_key,
    title: data.title,
    ...data.content,
  });
  return parsed.success ? parsed.data : null;
}
