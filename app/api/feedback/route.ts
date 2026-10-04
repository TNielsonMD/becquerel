import { NextResponse } from "next/server";
import { z } from "zod";
import { authErrorResponse, requireAuthorizedUser } from "@/lib/auth/authorized-user";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const FeedbackSchema = z.object({
  exposureId: z.string().uuid(),
  clientEventId: z.string().uuid(),
  feedback: z.enum(["useful", "not_useful"]),
}).strict();

export async function POST(request: Request) {
  let authorized;
  try { authorized = await requireAuthorizedUser(); } catch (error) { return authErrorResponse(error); }
  try {
    const input = FeedbackSchema.parse(await request.json());
    if (!hasSupabase()) {
      return NextResponse.json({ ok: true, persisted: false }, { headers: noStoreHeaders() });
    }
    const db = createAdminClient();
    const { error } = await db.rpc("record_second_look_feedback", {
      p_user_id: authorized.authUser.id,
      p_exposure_id: input.exposureId,
      p_client_event_id: input.clientEventId,
      p_feedback_type: input.feedback,
    });
    if (error) throw error;
    return NextResponse.json({ ok: true, persisted: true }, { headers: noStoreHeaders() });
  } catch {
    // Feedback is secondary telemetry and never blocks clinical Review.
    return NextResponse.json({ ok: false, error: "Feedback was not recorded." }, { status: 400, headers: noStoreHeaders() });
  }
}

function hasSupabase() {
  return Boolean((process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL) && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

function noStoreHeaders() {
  return { "Cache-Control": "no-store, max-age=0" };
}
