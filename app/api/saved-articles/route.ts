import { resolvePubMedPaper } from "@/lib/becqi/resources";
import { z } from "zod";
import { authErrorResponse, requireAuthorizedUser } from "@/lib/auth/authorized-user";
import { createAdminClient } from "@/lib/supabase/admin";

const SourceSchema = z.enum(["radiographics", "radiopaedia", "acr", "paper"]);
const KeySchema = z.object({ sourceType: SourceSchema, sourceId: z.string().min(1).max(500) }).strict();
const SaveSchema = KeySchema.extend({
  title: z.string().trim().min(2).max(500),
  summary: z.string().trim().max(2000).nullable(),
  publicationYear: z.number().int().min(1900).max(2200).nullable(),
  url: z.string().url().max(2000),
}).strict();

export async function GET() {
  let user; try { user = await requireAuthorizedUser(); } catch (error) { return authErrorResponse(error); }
  const { data, error } = await createAdminClient().from("saved_articles").select("source_type,source_id").eq("user_id", user.authUser.id);
  return error ? Response.json({ error: "Saved articles unavailable." }, { status: 500 }) : Response.json({ articleKeys: (data ?? []).map(row => `${row.source_type}:${row.source_id}`) });
}

export async function POST(request: Request) {
  let user; try { user = await requireAuthorizedUser(); } catch (error) { return authErrorResponse(error); }
  try {
    const raw = await request.json();
    let input;
    let paperMetadata: { external_doi?: string | null; external_journal?: string | null } = {};
    if (raw.sourceType === "paper") {
      const ref = KeySchema.parse(raw);
      const paper = await resolvePubMedPaper(ref.sourceId);
      if (!paper?.url) throw new Error("Paper unavailable.");
      input = { ...ref, title: paper.title, summary: null, publicationYear: paper.publicationYear ?? null, url: paper.url };
      paperMetadata = { external_doi: paper.doi ?? null, external_journal: paper.journal ?? null };
    } else input = SaveSchema.parse(raw);
    const db = createAdminClient();
    if (input.sourceType === "radiographics") {
      const { data: article, error: articleError } = await db.from("radiographics_articles").select("id").eq("id", input.sourceId).maybeSingle();
      if (articleError || !article) return Response.json({ error: "RadioGraphics article was not found." }, { status: 400 });
    }
    const result = input.sourceType === "radiographics"
      ? await db.from("saved_articles").upsert({ user_id: user.authUser.id, source_type: input.sourceType, source_id: input.sourceId, radiographics_article_id: input.sourceId, external_title: null, external_summary: null, external_publication_year: null, external_url: null }, { onConflict: "user_id,source_type,source_id" })
      : await db.from("saved_articles").upsert({ user_id: user.authUser.id, source_type: input.sourceType, source_id: input.sourceId, radiographics_article_id: null, external_title: input.title, external_summary: input.summary, external_publication_year: input.publicationYear, external_url: input.url, ...(input.sourceType === "paper" ? paperMetadata : {}) }, { onConflict: "user_id,source_type,source_id" });
    const { error } = result;
    if (error) throw error;
    return Response.json({ ok: true });
  } catch { return Response.json({ error: "Article could not be saved." }, { status: 400 }); }
}

export async function DELETE(request: Request) {
  let user; try { user = await requireAuthorizedUser(); } catch (error) { return authErrorResponse(error); }
  try {
    const input = KeySchema.parse(await request.json());
    const { error } = await createAdminClient().from("saved_articles").delete().eq("user_id", user.authUser.id).eq("source_type", input.sourceType).eq("source_id", input.sourceId);
    if (error) throw error;
    return Response.json({ ok: true });
  } catch { return Response.json({ error: "Article could not be removed." }, { status: 400 }); }
}
