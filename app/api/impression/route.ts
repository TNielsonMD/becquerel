import { trackRequest } from "@/lib/member-analytics/tracking";
import { after, NextResponse } from "next/server";
import { z } from "zod";
import { authErrorResponse, requireAuthorizedUser } from "@/lib/auth/authorized-user";
import { generateImpressionOnly } from "@/lib/impression/service";
import { createLatencyTrace, latencyDiagnosticsEnabled, serverTimingHeader, traceStage, withLatencyTrace } from "@/lib/latency/trace";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const RequestSchema = z.object({ report: z.string().min(20).max(100_000) }).strict();

export async function POST(request: Request) {
  const trace = createLatencyTrace("impression", request.headers.get("x-becquerel-trace-id") ?? request.headers.get("x-r-aid-trace-id") ?? undefined);
  return withLatencyTrace(trace, async () => {
    let authorized; try { authorized = await traceStage("impression.authorization", "server", requireAuthorizedUser); } catch (error) { return authErrorResponse(error); }
    return trackRequest(authorized.authUser.id, "impression", async () => {
    try {
      const input = await traceStage("impression.request_parse", "parsing", async () => RequestSchema.parse(await request.json()));
      const response = await traceStage("impression.service_total", "server", () => generateImpressionOnly(input.report));
      const result = NextResponse.json(response, { headers: { "Cache-Control": "no-store, max-age=0" } });
      if (latencyDiagnosticsEnabled()) { result.headers.set("Server-Timing", serverTimingHeader(trace)); result.headers.set("X-Becquerel-Trace-ID", trace.requestId); }
      return result;
    } catch {
      const result = NextResponse.json({ error: "Impression generation failed. The report was not stored." }, { status: 400, headers: { "Cache-Control": "no-store, max-age=0" } });
      if (latencyDiagnosticsEnabled()) { result.headers.set("Server-Timing", serverTimingHeader(trace)); result.headers.set("X-Becquerel-Trace-ID", trace.requestId); }
      return result;
    }
    }, after);
  });
}
