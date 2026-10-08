import { getCanonicalTopics } from "@/lib/learn/topicRepository";
import { z } from "zod";
import { authErrorResponse, requireAuthorizedUser } from "@/lib/auth/authorized-user";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeTopicKey } from "@/lib/learn/topicKeys";

const KeySchema = z.object({ topicKey: z.string().min(1).max(120) }).strict();
const SaveSchema = z.object({
  topicKey: z.string().min(1).max(120),
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().min(2).max(600),
  iconKey: z.string().trim().max(80).nullable().optional(),
}).strict();

export async function GET() {
  let user; try { user = await requireAuthorizedUser(); } catch (error) { return authErrorResponse(error); }
  const { data, error } = await createAdminClient().from("saved_topics").select("topic_key,title,description,icon_key,saved_at").eq("user_id", user.authUser.id);
  return error ? Response.json({ error: "Saved topics unavailable." }, { status: 500 }) : Response.json({ topicKeys: (data ?? []).map(row => row.topic_key), topics: data ?? [] });
}

export async function POST(request: Request) {
  let user; try { user = await requireAuthorizedUser(); } catch (error) { return authErrorResponse(error); }
  try {
    const raw = await request.json();
    let input;
    if (raw.source === "becqi") {
      const { topicKey } = KeySchema.extend({ source: z.literal("becqi") }).strict().parse(raw);
      const canonical = await getCanonicalTopics([topicKey]);
      const topic = canonical.found.get(normalizeTopicKey(topicKey));
      if (!topic) throw new Error("Unknown canonical topic.");
      input = { topicKey: topic.topicKey, title: topic.title, description: (topic.imagingPearls[0] ?? topic.boardPearl ?? "Saved radiology learning topic.").slice(0, 600), iconKey: null };
    } else input = SaveSchema.parse(raw);
    const { error } = await createAdminClient().from("saved_topics").upsert({ user_id: user.authUser.id, topic_key: normalizeTopicKey(input.topicKey), title: input.title, description: input.description, icon_key: input.iconKey ?? null, source: raw.source === "becqi" ? "becqi" : "learn", updated_at: new Date().toISOString() }, { onConflict: "user_id,topic_key" });
    if (error) throw error;
    return Response.json({ ok: true });
  } catch { return Response.json({ error: "Topic could not be saved." }, { status: 400 }); }
}

export async function DELETE(request: Request) {
  let user; try { user = await requireAuthorizedUser(); } catch (error) { return authErrorResponse(error); }
  try {
    const { topicKey } = KeySchema.parse(await request.json());
    const { error } = await createAdminClient().from("saved_topics").delete().eq("user_id", user.authUser.id).eq("topic_key", normalizeTopicKey(topicKey));
    if (error) throw error;
    return Response.json({ ok: true });
  } catch { return Response.json({ error: "Topic could not be removed." }, { status: 400 }); }
}
