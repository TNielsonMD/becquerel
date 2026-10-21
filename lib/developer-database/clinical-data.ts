import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { CanonicalTopicSchema } from "@/lib/ai/schemas/learn";
import { buildCatalog } from "./catalog";
import { readRecords } from "./repository";
export async function loadClinicalDatabase(signal?: AbortSignal) {
  signal?.throwIfAborted();
  try { const result = buildCatalog(await readRecords(createAdminClient(signal), signal)); signal?.throwIfAborted(); return result; }
  catch { signal?.throwIfAborted(); return null; }
}
export async function articleDetail(id: string, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const { data, error } = await createAdminClient(signal)
    .from("radiographics_articles")
    .select(
      "title,journal,authors,publication_year,volume,issue,pages,doi,abstract",
    )
    .eq("id", id)
    .maybeSingle();
  signal?.throwIfAborted();
  if (error) throw new Error("Article details are temporarily unavailable.");
  return data;
}
export async function topicDetail(key: string, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const { data, error } = await createAdminClient(signal)
    .from("knowledge_topics")
    .select("topic_key,title,content")
    .eq("topic_key", key)
    .maybeSingle();
  signal?.throwIfAborted();
  if (error) throw new Error("Topic details are temporarily unavailable.");
  if (!data) return null;
  const parsed = CanonicalTopicSchema.strict().safeParse({
    topicKey: data.topic_key,
    title: data.title,
    ...data.content,
  });
  return parsed.success ? parsed.data : null;
}
