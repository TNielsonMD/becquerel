import type {PrimaryStreamHooks} from '../clinical/primary-stream';
import type { IncomingMessage } from 'node:http';
import { z } from 'zod';
import { generateImpressionOnly } from '../../../lib/impression/service';
import { trackRequest, type TrackingOptions } from '../../../lib/member-analytics/tracking';
import { createLatencyTrace, latencyDiagnosticsEnabled, serverTimingHeader, traceStage, withLatencyTrace } from '../../../lib/latency/trace';
import { BodyError, readClinicalJson } from '../clinical/body';
import type { Diagnostics } from '../http';

const RequestSchema = z.object({ report: z.string().min(20).max(100_000) }).strict();
const failure = { error: 'Impression generation failed. The report was not stored.' };
export async function impression(request: IncomingMessage, userId: string, signal: AbortSignal, schedule: (work: () => Promise<void>) => void, diagnostic: Diagnostics, stream?: PrimaryStreamHooks): Promise<Response> {
  // Generate our own bounded identifier. Never reflect arbitrary caller trace strings.
  const trace = createLatencyTrace('impression');
  const tracking: TrackingOptions = {};
  return withLatencyTrace(trace, () => trackRequest(userId, 'impression', async () => {
    let status = 200;
    let body: unknown;
    try {
      signal.throwIfAborted();
      const input = await traceStage('impression.request_parse', 'parsing', async () => RequestSchema.parse(await readClinicalJson(request, signal)));
      signal.throwIfAborted();
      await stream?.admit();
      signal.throwIfAborted();
      body = await traceStage('impression.service_total', 'server', () => generateImpressionOnly(input.report, false, undefined, undefined, signal));
      // Usage has already been captured even if a noncooperative provider finished late.
      signal.throwIfAborted();
    } catch (error) {
      if (signal.aborted) {
        tracking.failureCategory = ['client_disconnect', 'impression_timeout', 'server_shutdown'].includes(signal.reason) ? signal.reason : 'request_cancelled';
        status = signal.reason === 'impression_timeout' ? 504 : signal.reason === 'server_shutdown' ? 503 : 499; body = { error: { code: 'request_cancelled', message: 'Request unavailable.' } }; }
      else if (error instanceof BodyError) { status = error.status; body = status === 400 ? failure : { error: { code: error.code, message: 'Request unavailable.' } }; }
      else {
        status = 400; body = failure;
        diagnostic({ event: 'request_failed', code: error instanceof Error && error.name === 'APIConnectionTimeoutError' ? 'provider_timeout' : 'impression_failed' });
      }
    }
    if(stream)({body,status}=stream.finalize(body,status));
    const headers: Record<string, string> = { 'Cache-Control': 'no-store, max-age=0' };
    if (latencyDiagnosticsEnabled()) { headers['Server-Timing'] = serverTimingHeader(trace); headers['X-Becquerel-Trace-ID'] = trace.requestId; }
    return Response.json(body, { status, headers });
  }, schedule, tracking));
}
