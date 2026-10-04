import { trackRequest } from "@/lib/member-analytics/tracking";
import { after, NextResponse } from "next/server";
import { z } from "zod";
import { reviewReport } from "@/lib/review/service";
import { authErrorResponse, requireAuthorizedUser } from "@/lib/auth/authorized-user";
import { createLatencyTrace, latencyDiagnosticsEnabled, serverTimingHeader, traceStage, withLatencyTrace } from "@/lib/latency/trace";
import { applySecondLookPhase1Safely } from "@/lib/second-look/phase1";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const RequestSchema = z.object({
  report: z.string().min(20).max(100_000),
  options: z.object({
    secondLook: z.boolean(),
    majorEditsOnly: z.boolean(),
  }),
});

export async function POST(request: Request) {
  const trace = createLatencyTrace("review", request.headers.get("x-becquerel-trace-id") ?? request.headers.get("x-r-aid-trace-id") ?? undefined);
  return withLatencyTrace(trace, async () => {
    let authorized;
    try { authorized = await traceStage("review.authorization", "server", requireAuthorizedUser); } catch (error) { return authErrorResponse(error); }
    return trackRequest(authorized.authUser.id, "review", async () => {
    try {
      const input = await traceStage("review.request_parse", "parsing", async () => RequestSchema.parse(await request.json()));
      const clinicalResponse = await traceStage("review.service_total", "server", () => reviewReport(input));
      const response = await traceStage("review.second_look_phase1", "database", () => applySecondLookPhase1Safely(clinicalResponse, {
        report: input.report,
        userId: authorized.authUser.id,
        requestId: trace.requestId,
      }));
      const result = await traceStage("review.response_construction", "server", async () => NextResponse.json(response, { headers: { "Cache-Control": "no-store, max-age=0" } }));
      if (latencyDiagnosticsEnabled()) { result.headers.set("Server-Timing", serverTimingHeader(trace)); result.headers.set("X-Becquerel-Trace-ID", trace.requestId); }
      return result;
    } catch {
      const result = NextResponse.json({ error: "Review failed. The report was not stored." }, { status: 400, headers: { "Cache-Control": "no-store, max-age=0" } });
      if (latencyDiagnosticsEnabled()) { result.headers.set("Server-Timing", serverTimingHeader(trace)); result.headers.set("X-Becquerel-Trace-ID", trace.requestId); }
      return result;
    }
    }, after);
  });
}
