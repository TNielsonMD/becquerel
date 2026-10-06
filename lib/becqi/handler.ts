import { randomUUID } from 'node:crypto';
import { authErrorResponse, requireAuthorizedUser } from '@/lib/auth/authorized-user';
import { trackRequest, type RequestCompletion, type TrackingOptions } from '@/lib/member-analytics/tracking';
import { readClinicalRequest, RequestPreparationError } from '@/lib/privacy/prepare';
import { BecqiRequestSchema, buildConversationInput, type BecqiRequest } from './context';
import { becqiConfiguration } from './config';
import { acquireBecqiGeneration, BecqiRateLimitError } from './rate-limit';
import { streamBecqi } from './service';
import { lookupBecqiResources, internalResourceReply, type InternalResourceLookup } from './internal-resources';
import type { BecqiStreamEvent } from './types';

export const BECQI_TIMEOUT_MS = 240_000;
const headers = { 'Cache-Control': 'no-store, max-age=0' };
export function becqiError(error: unknown, signal?: AbortSignal) {
  if (error instanceof RequestPreparationError) return { code: error.code, status: error.status, message: error.message };
  if (error instanceof BecqiRateLimitError) return { code: 'rate_limit', status: 429, message: error.message };
  if (signal?.reason === 'timeout' || (error instanceof Error && error.name === 'APIConnectionTimeoutError')) return { code: 'timeout', status: 504, message: 'Becqi took too long. Try again.' };
  if (signal?.aborted) return { code: 'interrupted', status: 499, message: 'Response stopped.' };
  return { code: 'model_error', status: 502, message: "Becqi couldn't complete that response. Try again." };
}
type Dependencies = {
  authorize: typeof requireAuthorizedUser;
  acquire: typeof acquireBecqiGeneration;
  lookup?: typeof lookupBecqiResources;
  generate: (input: BecqiRequest, signal: AbortSignal) => AsyncIterable<string>;
};
const defaults: Dependencies = { authorize: requireAuthorizedUser, acquire: acquireBecqiGeneration, generate: streamBecqi, lookup: lookupBecqiResources };
export async function handleBecqi(request: Request, schedule: (work: () => Promise<void>) => void, dependencies: Dependencies = defaults) {
  let user;
  try { user = await dependencies.authorize(); } catch (error) { return authErrorResponse(error); }
  let resolveCompletion!: (value: RequestCompletion) => void;
  const completion = new Promise<RequestCompletion>(resolve => { resolveCompletion = resolve; });
  const tracking: TrackingOptions = {};
  return trackRequest(user.authUser.id, 'becqi', async () => {
    let release: (() => Promise<void>) | undefined;
    try {
      let input: BecqiRequest;
      try { input = BecqiRequestSchema.parse(await readClinicalRequest(request)); }
      catch (error) { throw error instanceof RequestPreparationError ? error : new RequestPreparationError('malformed_request'); }
      const config = becqiConfiguration();
      tracking.metadata = { model: config.model, reasoning_effort: config.reasoningEffort, review_mode: input.caseContext?.metadata.reviewMode ?? input.reviewMode, has_case_context: Boolean(input.caseContext), case_context_version: input.caseContext?.version, conversation_session_id: input.sessionId, conversation_turn_number: input.turnNumber, web_search_used: false };
      buildConversationInput(input); // Reject oversize current cases whole; never silently truncate clinical text.
      release = await dependencies.acquire(user.authUser.id, randomUUID());
      if (request.signal.aborted) { await release(); throw new Error('Client disconnected.'); }
      tracking.completion = completion;
      const abort = new AbortController();
      const disconnect = () => abort.abort('client_disconnected');
      request.signal.addEventListener('abort', disconnect, { once: true });
      const timeout = setTimeout(() => abort.abort('timeout'), BECQI_TIMEOUT_MS);
      const encoder = new TextEncoder();
      let cancelled = false;
      const body = new ReadableStream<Uint8Array>({
        async start(controller) {
          const emit = (event: BecqiStreamEvent) => { if (!cancelled) controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`)); };
          let result: RequestCompletion = { outcome: 'failed', httpStatus: 502, failureCategory: 'model_error' };
          try {
            let lookup: InternalResourceLookup | undefined;
            if (dependencies.lookup) {
              let timer: ReturnType<typeof setTimeout> | undefined;
              try { lookup = await Promise.race([dependencies.lookup(input), new Promise<InternalResourceLookup>(resolve => { timer = setTimeout(() => resolve({ requested: true, available: false, resources: [] }), 5000); })]); }
              finally { clearTimeout(timer); }
            }
            abort.signal.throwIfAborted();
            if (lookup?.requested) {
              // Resource discovery answers are derived directly from retrieved metadata, not
              // freehand model citations. This guarantees every catalog claim is verified.
              // Use the same delta transport and client reveal queue as model responses.
              for (const text of internalResourceReply(lookup).match(/.{1,32}(?:\s|$)|\S+/gs) ?? []) {
                abort.signal.throwIfAborted();
                emit({ type: 'delta', text });
              }
              if (lookup.resources.length) emit({ type: 'resources', sources: [], topics: [], resources: lookup.resources });
            } else for await (const text of dependencies.generate(input, abort.signal)) emit({ type: 'delta', text });
            abort.signal.throwIfAborted();
            emit({ type: 'done' });
            result = { outcome: 'success', httpStatus: 200 };
          } catch (error) {
            const safe = becqiError(error, abort.signal);
            result = { outcome: 'failed', httpStatus: safe.status, failureCategory: safe.code };
            try { emit({ type: 'error', code: safe.code, message: safe.message }); } catch { /* Disconnected consumer. */ }
          } finally {
            clearTimeout(timeout); request.signal.removeEventListener('abort', disconnect);
            try { await release?.(); } catch { console.error('Becqi generation release failed.'); }
            resolveCompletion({ ...result, finishedAt: Date.now() });
            if (!cancelled) { try { controller.close(); } catch { /* Consumer disconnected. */ } }
          }
        },
        cancel() { cancelled = true; abort.abort('client_disconnected'); },
      });
      return new Response(body, { headers: { ...headers, 'Content-Type': 'application/x-ndjson', 'X-Accel-Buffering': 'no' } });
    } catch (error) {
      const safe = becqiError(error, request.signal);
      tracking.failureCategory = safe.code;
      return Response.json({ error: safe.message, code: safe.code }, { status: safe.status === 499 ? 400 : safe.status, headers: { ...headers, ...(error instanceof BecqiRateLimitError ? { 'Retry-After': String(error.retryAfter) } : {}) } });
    }
  }, schedule, tracking);
}
