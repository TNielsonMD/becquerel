import { trackRequest } from "@/lib/member-analytics/tracking";
import { after, NextResponse } from "next/server";
import { LearnRequestSchema, resolveLearnTopics } from "@/lib/learn/service";
import { authErrorResponse, requireAuthorizedUser } from "@/lib/auth/authorized-user";
import { getSuggestedReading } from "@/lib/learn/suggestedReading";
import { canManageRadiopaedia } from "@/lib/radiopaedia/topicMapping";
import { createLatencyTrace, latencyDiagnosticsEnabled, serverTimingHeader, traceStage, withLatencyTrace } from "@/lib/latency/trace";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const trace = createLatencyTrace("learn", request.headers.get("x-becquerel-trace-id") ?? request.headers.get("x-r-aid-trace-id") ?? undefined);
  return withLatencyTrace(trace, async () => {
    let user; try { user = await traceStage("learn.authorization", "server", requireAuthorizedUser); } catch (error) { return authErrorResponse(error); }
    return trackRequest(user.authUser.id, "learn", async () => {
    try {
      const input = await traceStage("learn.request_parse", "parsing", async () => LearnRequestSchema.parse(await request.json()));
      const response = await traceStage("learn.topic_resolution_total", "server", () => resolveLearnTopics(input.topicKeys));
      const canManage = await canManageRadiopaedia(user.profile.email);
      const suggestedReading = await traceStage("learn.suggested_reading_total", "retrieval", () => getSuggestedReading(response.topics, 3, canManage));
      const result = await traceStage("learn.response_construction", "server", async () => NextResponse.json({ ...response, suggestedReading }, { headers: { "Cache-Control": "no-store, max-age=0" } }));
      if (latencyDiagnosticsEnabled()) { result.headers.set("Server-Timing", serverTimingHeader(trace)); result.headers.set("X-Becquerel-Trace-ID", trace.requestId); }
      return result;
    } catch {
      const result = NextResponse.json({ error: "Learning content failed. No report content was sent to the Learn endpoint." }, { status: 400, headers: { "Cache-Control": "no-store, max-age=0" } });
      if (latencyDiagnosticsEnabled()) { result.headers.set("Server-Timing", serverTimingHeader(trace)); result.headers.set("X-Becquerel-Trace-ID", trace.requestId); }
      return result;
    }
    }, after);
  });
}
