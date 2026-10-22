import { LegacyValidationError, legacyFailure, legacyInput } from '@/lib/security/legacy-errors';
import { z } from "zod";
import { authErrorResponse, requireAuthorizedUser } from "@/lib/auth/authorized-user";
import { createAdminClient } from "@/lib/supabase/admin";
import { canManageRadiopaedia } from "@/lib/radiopaedia/topicMapping";
import { normalizeRadiopaediaUrl } from "@/lib/radiopaedia/normalize";

const Schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("verify"), mappingId: z.string().uuid() }).strict(),
  z.object({ action: z.literal("reject"), mappingId: z.string().uuid() }).strict(),
  z.object({ action: z.literal("edit"), mappingId: z.string().uuid(), url: z.string().trim().min(1).max(500) }).strict(),
]);

export async function PATCH(request: Request) {
  let user; try { user = await requireAuthorizedUser(); } catch (error) { return authErrorResponse(error); }
  if (!await canManageRadiopaedia(user.profile.email)) return Response.json({ error: "Mapping management is not authorized." }, { status: 403 });
  try {
    const input = await legacyInput(request, Schema);
    const db = createAdminClient();
    const now = new Date().toISOString();
    const changes = input.action === "verify"
      ? { status: "verified", verified_at: now, verified_by: user.authUser.id, rejected_at: null, rejected_by: null, updated_at: now }
      : input.action === "reject"
        ? { status: "rejected", rejected_at: now, rejected_by: user.authUser.id, verified_at: null, verified_by: null, updated_at: now }
        : (() => { const corrected = (() => { try { return normalizeRadiopaediaUrl(input.url); } catch { throw new LegacyValidationError('mapping_url'); } })(); return { radiopaedia_slug: corrected.slug, radiopaedia_url: corrected.url, status: "candidate", source: "human_corrected", verified_at: null, verified_by: null, rejected_at: null, rejected_by: null, updated_at: now }; })();
    const { data, error } = await db.from("radiopaedia_topic_mappings").update(changes).eq("id", input.mappingId).select("id,radiopaedia_url,status").single();
    if (error || !data) throw error ?? new Error("Mapping not found.");
    return Response.json({ mapping: data });
  } catch (error) {
    return legacyFailure(error, 'mutation');
  }
}
