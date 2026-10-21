import type { IncomingMessage } from 'node:http';
import type { BearerAuthorizedUser } from '../../../lib/auth/bearer-user';
import { LearnGenerationTimeoutError, LearnRequestSchema, resolveLearnTopics } from '../../../lib/learn/service';
import { getSuggestedReading } from '../../../lib/learn/suggestedReading';
import { canManageRadiopaedia } from '../../../lib/radiopaedia/topicMapping';
import { trackRequest, type TrackingOptions } from '../../../lib/member-analytics/tracking';
import { createLatencyTrace, latencyDiagnosticsEnabled, serverTimingHeader, traceStage, withLatencyTrace } from '../../../lib/latency/trace';
import { BodyError, readClinicalJson } from '../clinical/body';
import type { Diagnostics } from '../http';

export const LEARN_BODY_LIMIT = 16 * 1024;
const failure = { error: 'Learning content failed. No report content was sent to the Learn endpoint.' };

export async function learn(request: IncomingMessage, user: BearerAuthorizedUser, signal: AbortSignal, schedule: (work: () => Promise<void>) => void, diagnostic: Diagnostics, sharedDeadlineMs = 180_000): Promise<Response> {
  const trace = createLatencyTrace('learn');
  const tracking: TrackingOptions = {};
  const owned = new Set<Promise<unknown>>();
  // Creator's ALS usage state remains live until actual provider work settles,
  // even if this HTTP caller has left. Joiners never account for it a second time.
  const afterOwnedWork = (persist: () => Promise<void>) => schedule(async () => {
    await Promise.allSettled([...owned]);
    owned.clear();
    await persist();
  });
  return withLatencyTrace(trace, () => trackRequest(user.authUser.id, 'learn', async () => {
    let status = 200;
    let body: unknown;
    try {
      signal.throwIfAborted();
      const input = await traceStage('learn.request_parse', 'parsing', async () => LearnRequestSchema.parse(await readClinicalJson(request, signal, LEARN_BODY_LIMIT)));
      signal.throwIfAborted();
      const resolved = await traceStage('learn.topic_resolution_total', 'server', () => resolveLearnTopics(input.topicKeys, signal, { sharedDeadlineMs, observeOwnedWork: work => { owned.add(work); } }));
      signal.throwIfAborted();
      // Preserve the legacy fresh mapping-permission check after topic resolution.
      const canManage = await canManageRadiopaedia(user.profile.email, signal);
      signal.throwIfAborted();
      const suggestedReading = await traceStage('learn.suggested_reading_total', 'retrieval', () => getSuggestedReading(resolved.topics, 3, canManage, signal));
      signal.throwIfAborted();
      body = { ...resolved, suggestedReading };
    } catch (error) {
      if (signal.aborted) {
        tracking.failureCategory = ['client_disconnect', 'learn_timeout', 'server_shutdown'].includes(signal.reason) ? signal.reason : 'request_cancelled';
        status = signal.reason === 'learn_timeout' ? 504 : signal.reason === 'server_shutdown' ? 503 : 499;
        body = { error: { code: 'request_cancelled', message: 'Request unavailable.' } };
      } else if (error instanceof LearnGenerationTimeoutError) {
        status = 504; tracking.failureCategory = 'learn_generation_timeout';
        body = { error: { code: 'learn_generation_timeout', message: 'Request unavailable.' } };
      } else if (error instanceof BodyError) {
        status = error.status; body = status === 400 ? failure : { error: { code: error.code, message: 'Request unavailable.' } };
      } else {
        status = 400; body = failure;
        diagnostic({ event: 'request_failed', code: 'learn_failed' });
      }
    }
    const headers: Record<string, string> = { 'Cache-Control': 'no-store, max-age=0' };
    if (latencyDiagnosticsEnabled()) { headers['Server-Timing'] = serverTimingHeader(trace); headers['X-Becquerel-Trace-ID'] = trace.requestId; }
    return Response.json(body, { status, headers });
  }, afterOwnedWork, tracking));
}
