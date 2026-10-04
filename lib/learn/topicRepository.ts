import { CanonicalTopicSchema } from "@/lib/ai/schemas/learn";
import type { CanonicalLearnTopic } from "@/lib/types";
import { SEED_TOPICS } from "./seedRepository";
import { normalizeTopicKey } from "./topicKeys";
import { traceStage } from "@/lib/latency/trace";

const memory = new Map<string, CanonicalLearnTopic>(
  Object.values(SEED_TOPICS).map((topic) => [topic.topicKey, topic]),
);

export async function getCanonicalTopics(keys: string[]) {
  const normalized = [...new Set(keys.map(normalizeTopicKey))];
  const found = new Map<string, CanonicalLearnTopic>();
  const missing: string[] = [];

  for (const key of normalized) {
    const cached = memory.get(key);
    if (cached) found.set(key, cached); else missing.push(key);
  }

  if (missing.length && hasSupabaseRepository()) {
    try {
      const remote = await traceStage("learn.db.canonical_topic_lookup", "database", () => loadFromSupabase(missing), { operation: "select", table: "knowledge_topics", itemCount: missing.length });
      for (const topic of remote) {
        const key = normalizeTopicKey(topic.topicKey);
        memory.set(key, { ...topic, topicKey: key });
        found.set(key, { ...topic, topicKey: key });
      }
    } catch {
      // A repository outage should not block Learn; missing topics can still be generated.
    }
  }

  return {
    found,
    missing: normalized.filter((key) => !found.has(key)),
  };
}

export async function saveCanonicalTopics(topics: CanonicalLearnTopic[]) {
  const clean = topics.map((topic) => CanonicalTopicSchema.strict().parse({ ...topic, topicKey: normalizeTopicKey(topic.topicKey) }));
  for (const topic of clean) memory.set(topic.topicKey, topic);
  if (hasSupabaseRepository() && clean.length) {
    try {
      await traceStage("learn.db.canonical_topic_upsert", "database", () => upsertToSupabase(clean), { operation: "upsert", table: "knowledge_topics", itemCount: clean.length });
    } catch {
      // Keep the process-memory cache even if durable persistence is temporarily unavailable.
    }
  }
}

function hasSupabaseRepository() {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

async function loadFromSupabase(keys: string[]): Promise<CanonicalLearnTopic[]> {
  const url = process.env.SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const inFilter = `(${keys.map((item) => `"${item.replaceAll('"', '')}"`).join(",")})`;
  const endpoint = `${url}/rest/v1/knowledge_topics?select=topic_key,title,content&topic_key=in.${encodeURIComponent(inFilter)}`;
  const response = await fetch(endpoint, {
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
    },
    cache: "no-store",
  });
  if (!response.ok) return [];
  const rows = await response.json() as Array<{ topic_key: string; title: string; content: Omit<CanonicalLearnTopic, "topicKey" | "title"> }>;
  return rows.flatMap((row) => {
    const result = CanonicalTopicSchema.strict().safeParse({ topicKey: row.topic_key, title: row.title, ...row.content });
    return result.success ? [result.data] : [];
  });
}

async function upsertToSupabase(topics: CanonicalLearnTopic[]) {
  const url = process.env.SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const rows = topics.map(({ topicKey, title, ...content }) => ({
    topic_key: topicKey,
    title,
    content,
    updated_at: new Date().toISOString(),
  }));
  const response = await fetch(`${url}/rest/v1/knowledge_topics?on_conflict=topic_key`, {
    method: "POST",
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify(rows),
  });
  if (!response.ok) throw new Error("Failed to persist generated learning topics.");
}
