import { z } from "zod";
import { authErrorResponse, requireAuthorizedUser } from "@/lib/auth/authorized-user";
import { createAdminClient } from "@/lib/supabase/admin";

const UpdateSchema = z.object({
  theme: z.enum(["light", "refined-blue", "monochromatic", "warm"]),
  secondLookEnabled: z.boolean(),
  majorEditsOnly: z.boolean(),
  learnEnabled: z.boolean(),
  reviewMode: z.enum(["full", "impression_only"]),
  fontFamily: z.enum(["inter", "ibm_plex_sans", "atkinson_hyperlegible", "neuton"]),
  fontSize: z.enum(["small", "default", "large"]),
}).strict();

export async function GET() {
  try { const user = await requireAuthorizedUser(); return Response.json(user.preferences); }
  catch (error) { return authErrorResponse(error); }
}

export async function PATCH(request: Request) {
  let user;
  try { user = await requireAuthorizedUser(); } catch (error) { return authErrorResponse(error); }
  try {
    const input = UpdateSchema.parse(await request.json());
    const { error } = await createAdminClient().from("user_preferences").update({
      theme: input.theme,
      second_look_enabled: input.secondLookEnabled,
      major_edits_only: input.majorEditsOnly,
      learn_enabled: input.learnEnabled,
      review_mode: input.reviewMode,
      font_family: input.fontFamily,
      font_size: input.fontSize,
      updated_at: new Date().toISOString(),
    }).eq("user_id", user.authUser.id);
    if (error) throw error;
    return Response.json({ ok: true });
  } catch { return Response.json({ error: "Preferences could not be saved." }, { status: 400 }); }
}
