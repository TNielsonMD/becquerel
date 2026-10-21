import { randomUUID } from 'node:crypto';
import 'server-only';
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
  if (signal?.reason === 'timeout' || signal?.reason === 'becqi_timeout' || (error instanceof Error && error.name === 'APIConnectionTimeoutError')) return { code: 'timeout', status: 504, message: 'Becqi took too long. Try again.' };
  if (signal?.aborted) return { code: 'interrupted', status: 499, message: 'Response stopped.' };
  return { code: 'model_error', status: 502, message: "Becqi couldn't complete that response. Try again." };
}
export type BecqiExecutionDependencies = {
  acquire: typeof acquireBecqiGeneration;
  lookup?: (input: BecqiRequest, signal?: AbortSignal) => Promise<InternalResourceLookup>;
  generate: (input: BecqiRequest, signal: AbortSignal) => AsyncIterable<string>;
};
export const becqiExecutionDefaults: BecqiExecutionDependencies = { acquire: acquireBecqiGeneration, generate: streamBecqi, lookup: (input, signal) => lookupBecqiResources(input, undefined, signal) };
export type BecqiExecutionOptions = { backpressure?: boolean; timeoutMs?: number; lookupTimeoutMs?: number; track?: <T>(work: Promise<T>) => Promise<T> };
export async function executeBecqi(request: Request, userId: string, schedule: (work: () => Promise<void>) => void, dependencies: BecqiExecutionDependencies = becqiExecutionDefaults, options: BecqiExecutionOptions = {}) {
  let resolveCompletion!: (value: RequestCompletion) => void;
  const completion = new Promise<RequestCompletion>(resolve => { resolveCompletion = resolve; });
  const tracking: TrackingOptions = {};
  return trackRequest(userId, 'becqi', async () => {
    let release: (() => Promise<void>) | undefined;
    try {
      request.signal.throwIfAborted();
      let input: BecqiRequest;
      try { input = BecqiRequestSchema.parse(await readClinicalRequest(request)); }
      catch (error) { throw error instanceof RequestPreparationError ? error : new RequestPreparationError('malformed_request'); }
      const config = becqiConfiguration();
      tracking.metadata = { model: config.model, reasoning_effort: config.reasoningEffort, review_mode: input.caseContext?.metadata.reviewMode ?? input.reviewMode, has_case_context: Boolean(input.caseContext), case_context_version: input.caseContext?.version, conversation_session_id: input.sessionId, conversation_turn_number: input.turnNumber, web_search_used: false };
      buildConversationInput(input); // Reject oversize current cases whole; never silently truncate clinical text.
      request.signal.throwIfAborted();
      release = await dependencies.acquire(userId, randomUUID());
      if (request.signal.aborted) { const cleanup = release; release = undefined; await cleanup(); throw new Error('Client disconnected.'); }
      tracking.completion = completion;
      const abort = new AbortController();
      const disconnect = () => abort.abort(request.signal.reason === 'becqi_timeout' ? 'timeout' : 'client_disconnected');
      request.signal.addEventListener('abort', disconnect, { once: true });
      const timeout = setTimeout(() => abort.abort('timeout'), options.timeoutMs ?? BECQI_TIMEOUT_MS);
      const encoder = new TextEncoder();
      let cancelled = false;
      let resume: (() => void) | undefined;
      const wake = () => { resume?.(); resume = undefined; };
      abort.signal.addEventListener('abort', wake);
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          // Start inside trackRequest's AsyncLocalStorage context. Never detach unobserved work.
          const work = (async () => {
          const emit = (event: BecqiStreamEvent): Promise<void> | void => {
            if (cancelled) return;
            const encoded = encoder.encode(`${JSON.stringify(event)}\n`);
            if (encoded.byteLength > 100_000) throw new Error('Stream frame exceeds the bounded transport.');
            controller.enqueue(encoded);
            if (options.backpressure && event.type !== 'done' && event.type !== 'error' && (controller.desiredSize ?? 0) <= 0) {
              return new Promise<void>(resolve => { resume = resolve; if (abort.signal.aborted) wake(); }).then(() => abort.signal.throwIfAborted());
            }
          };
          let hasContent = false;
          let result: RequestCompletion = { outcome: 'failed', httpStatus: 502, failureCategory: 'model_error' };
          try {
            let lookup: InternalResourceLookup | undefined;
            if (dependencies.lookup) {
              let timer: ReturnType<typeof setTimeout> | undefined;
              const lookupAbort = new AbortController();
              const lookupSignal = AbortSignal.any([abort.signal, lookupAbort.signal]);
              let stopped!: () => void;
              const cancelledLookup = new Promise<never>((_, reject) => { stopped = () => reject(new Error('Lookup cancelled.')); abort.signal.addEventListener('abort', stopped, {once:true}); if(abort.signal.aborted)stopped(); });
              try { lookup = await Promise.race([(() => { const work = dependencies.lookup!(input, lookupSignal); options.track?.(work); return work; })(), new Promise<InternalResourceLookup>(resolve => { timer = setTimeout(() => { lookupAbort.abort(); resolve({ requested: true, available: false, resources: [] }); }, options.lookupTimeoutMs ?? 5000); }), cancelledLookup]); }
              finally { clearTimeout(timer); abort.signal.removeEventListener('abort', stopped); }
            }
            abort.signal.throwIfAborted();
            if (lookup?.requested) {
              // Resource discovery answers are derived directly from retrieved metadata, not
              // freehand model citations. This guarantees every catalog claim is verified.
              // Use the same delta transport and client reveal queue as model responses.
              for (const text of internalResourceReply(lookup).match(/.{1,32}(?:\s|$)|\S+/gs) ?? []) {
                abort.signal.throwIfAborted();
                hasContent ||= /\S/.test(text);
                const frame = emit({ type: 'delta', text }); if (options.backpressure) await frame;
              }
              if (lookup.resources.length) { const frame = emit({ type: 'resources', sources: [], topics: [], resources: lookup.resources }); if (options.backpressure) await frame; }
            } else for await (const text of dependencies.generate(input, abort.signal)) { hasContent ||= /\S/.test(text); const frame = emit({ type: 'delta', text }); if (options.backpressure) await frame; }
            abort.signal.throwIfAborted();
            if (!hasContent) throw new Error('Becqi returned no response content.');
            emit({ type: 'done' });
            result = { outcome: 'success', httpStatus: 200 };
          } catch (error) {
            const safe = becqiError(error, abort.signal);
            result = { outcome: 'failed', httpStatus: safe.status, failureCategory: safe.code };
            try { emit({ type: 'error', code: safe.code, message: safe.message }); } catch { /* Disconnected consumer. */ }
          } finally {
            clearTimeout(timeout); request.signal.removeEventListener('abort', disconnect); abort.signal.removeEventListener('abort', wake); wake();
            try { await release?.(); } catch { console.error('Becqi generation release failed.'); }
            resolveCompletion({ ...result, finishedAt: Date.now() });
            if (!cancelled) { try { controller.close(); } catch { /* Consumer disconnected. */ } }
          }
          })();
          options.track?.(work);
          void work.catch(() => { resolveCompletion({ outcome: 'failed', httpStatus: 502, failureCategory: 'model_error', finishedAt: Date.now() }); });
        },
        pull() { wake(); },
        cancel() { cancelled = true; abort.abort('client_disconnected'); wake(); },
      });
      return new Response(body, { headers: { ...headers, 'Content-Type': 'application/x-ndjson', 'X-Accel-Buffering': 'no' } });
    } catch (error) {
      const safe = becqiError(error, request.signal);
      tracking.failureCategory = safe.code;
      return Response.json({ error: safe.message, code: safe.code }, { status: safe.status === 499 ? 400 : safe.status, headers: { ...headers, ...(error instanceof BecqiRateLimitError ? { 'Retry-After': String(error.retryAfter) } : {}) } });
    }
  }, schedule, tracking);
}
