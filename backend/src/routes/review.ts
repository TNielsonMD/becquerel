import type {PrimaryStreamHooks} from '../clinical/primary-stream';
import type { IncomingMessage } from 'node:http';
import { z } from 'zod';
import { reviewReport } from '../../../lib/review/service';
import { applySecondLookPhase1Safely } from '../../../lib/second-look/phase1';
import { trackRequest, type TrackingOptions } from '../../../lib/member-analytics/tracking';
import { createLatencyTrace, latencyDiagnosticsEnabled, serverTimingHeader, traceStage, withLatencyTrace } from '../../../lib/latency/trace';
import { BodyError, readClinicalJson } from '../clinical/body';
import type { Diagnostics } from '../http';

const RequestSchema = z.object({ report: z.string().min(20).max(100_000), options: z.object({ secondLook: z.boolean(), majorEditsOnly: z.boolean() }) });
const failure = { error: 'Review failed. The report was not stored.' };
export async function review(request: IncomingMessage, userId: string, signal: AbortSignal, schedule: (work: () => Promise<void>) => void, diagnostic: Diagnostics, stream?: PrimaryStreamHooks): Promise<Response> {
  // Preserve the existing operation identity for deduplication; ingress validates it.
  const trace = createLatencyTrace('review', reviewOperationId(request));
  const tracking: TrackingOptions = {};
  return withLatencyTrace(trace, () => trackRequest(userId, 'review', async () => {
    let status = 200;
    let body: unknown;
    try {
      signal.throwIfAborted();
      const input = await traceStage('review.request_parse', 'parsing', async () => RequestSchema.parse(await readClinicalJson(request, signal)));
      signal.throwIfAborted();
      await stream?.admit();
      signal.throwIfAborted();
      const clinical = await traceStage('review.service_total', 'server', () => reviewReport(input, false, undefined, undefined, signal));
      signal.throwIfAborted();
      body = await traceStage('review.second_look_phase1', 'database', () => applySecondLookPhase1Safely(clinical, {
        report: input.report, userId, requestId: trace.requestId,
      }, undefined, { signal, onError: () => diagnostic({ event: 'request_failed', code: 'second_look_failed' }) }));
      // Usage has already been captured even if a noncooperative provider finished late.
      signal.throwIfAborted();
    } catch (error) {
      if (signal.aborted) {
        tracking.failureCategory = ['client_disconnect', 'review_timeout', 'server_shutdown'].includes(signal.reason) ? signal.reason : 'request_cancelled';
        status = signal.reason === 'review_timeout' ? 504 : signal.reason === 'server_shutdown' ? 503 : 499; body = { error: { code: 'request_cancelled', message: 'Request unavailable.' } }; }
      else if (error instanceof BodyError) { status = error.status; body = status === 400 ? failure : { error: { code: error.code, message: 'Request unavailable.' } }; }
      else {
        status = 400; body = failure;
        diagnostic({ event: 'request_failed', code: error instanceof Error && error.name === 'APIConnectionTimeoutError' ? 'provider_timeout' : 'review_failed' });
      }
    }
    if(stream)({body,status}=stream.finalize(body,status));
    const headers: Record<string, string> = { 'Cache-Control': 'no-store, max-age=0' };
    if (latencyDiagnosticsEnabled()) { headers['Server-Timing'] = serverTimingHeader(trace); headers['X-Becquerel-Trace-ID'] = trace.requestId; }
    return Response.json(body, { status, headers });
  }, schedule, tracking));
}

export function reviewOperationId(request: IncomingMessage): string | undefined {
  const value = request.headers['x-becquerel-trace-id'] ?? request.headers['x-r-aid-trace-id'];
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(value)) throw new BodyError(400, 'invalid_trace_id');
  return value;
}
