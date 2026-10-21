"use client";
import { z } from 'zod';
import { createClient } from '../supabase/client';
import { learnApiOrigin } from '../learn/browser-transport';
import { feedbackSchema, interactionSchema, searchSchema, supportingPaths, type SupportingOperation } from './contracts';
import type { SuggestedReadingResource } from '../types';
const resource = z.object({ id: z.string(), saveKey: z.string(), source: z.enum(['radiographics', 'radiopaedia', 'acr']), sourceLabel: z.string(), title: z.string(), summary: z.string().nullable(), abstractExcerpt: z.string().nullable(), publicationYear: z.number().nullable(), url: z.string(), matchedTopicKey: z.string().nullable(), matchedTopicTitle: z.string().nullable() }).passthrough();
const responses = { feedback: z.object({ ok: z.literal(true), persisted: z.literal(true) }).strict(), interaction: z.object({ ok: z.literal(true) }).strict(), search: z.object({ results: z.array(resource) }).strict() };
const inputs = { feedback: feedbackSchema, interaction: interactionSchema, search: searchSchema };
type Results = { feedback: { ok: true; persisted: true }; interaction: { ok: true }; search: { results: SuggestedReadingResource[] } };
type SessionResult = { data: { session: { access_token: string; expires_at?: number; user: { id: string } } | null }; error: unknown };
export type SupportingBrowserDependencies = { apiOrigin?: string; pageOrigin?: string; getSession: () => Promise<SessionResult>; fetch: typeof fetch };
export class SupportingTransportError extends Error {
  constructor(readonly code: 'configuration' | 'session' | 'authentication' | 'membership' | 'request' | 'network' | 'response' | 'timeout') {
    super(code === 'configuration' ? 'The backend is not configured.' : ['session', 'authentication'].includes(code) ? 'Sign in again to continue.' : code === 'membership' ? 'Your account is not currently authorized.' : 'The request could not be completed. Please retry.'); this.name = 'SupportingTransportError';
  }
}
/** Observes non-cooperative completions while releasing this caller on abort. */
function cancelled<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => { signal.removeEventListener('abort', abort); reject(new DOMException('Request cancelled.', 'AbortError')); };
    signal.addEventListener('abort', abort, { once: true });
    void promise.then(value => { signal.removeEventListener('abort', abort); if (signal.aborted) abort(); else resolve(value); }, error => { signal.removeEventListener('abort', abort); reject(error); });
    if (signal.aborted) abort();
  });
}
/** Fixed supporting operations only. Identity is a stale-response guard, not an authorization claim. */
export async function requestSupporting<T extends SupportingOperation>(operation: T, input: unknown, options: { expectedUserId: string; signal?: AbortSignal; keepalive?: boolean }, dependencies?: SupportingBrowserDependencies): Promise<Results[T]> {
  const deadline = new AbortController(), timer = setTimeout(() => deadline.abort(), operation === 'search' ? 75_000 : 25_000);
  const signal = options.signal ? AbortSignal.any([options.signal, deadline.signal]) : deadline.signal;
  try {
    signal.throwIfAborted();
    if (!Object.hasOwn(supportingPaths, operation)) throw new SupportingTransportError('request');
    let body: unknown; try { body = inputs[operation].parse(input); } catch { throw new SupportingTransportError('request'); }
    if (!options.expectedUserId) throw new SupportingTransportError('session');
    const deps = dependencies ?? { apiOrigin: process.env.NEXT_PUBLIC_BECQUEREL_API_ORIGIN, pageOrigin: typeof window === 'undefined' ? undefined : window.location.origin, getSession: () => createClient().auth.getSession(), fetch: globalThis.fetch };
    let origin: string; try { origin = learnApiOrigin(deps.apiOrigin, deps.pageOrigin); } catch { throw new SupportingTransportError('configuration'); }
    async function session() {
      try {
        const result = await cancelled(deps.getSession(), signal); signal.throwIfAborted(); const value = result.data?.session;
        if (result.error || !value?.access_token || value.user.id !== options.expectedUserId || (value.expires_at !== undefined && value.expires_at * 1000 <= Date.now())) throw new Error();
        return value;
      } catch { signal.throwIfAborted(); throw new SupportingTransportError('session'); }
    }
    const current = await session(); signal.throwIfAborted(); const fetch = deps.fetch;
    let response: Response;
    try { response = await cancelled(fetch(`${origin}${supportingPaths[operation]}`, { method: 'POST', mode: 'cors', credentials: 'omit', cache: 'no-store', redirect: 'error', signal, ...(operation === 'interaction' ? { keepalive: options.keepalive === true } : {}), headers: { Authorization: `Bearer ${current.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), signal); }
    catch { signal.throwIfAborted(); throw new SupportingTransportError('network'); }
    if (!response.ok) throw new SupportingTransportError(response.status === 401 ? 'authentication' : response.status === 403 ? 'membership' : 'request');
    let result: Results[T];
    try { result = responses[operation].parse(await cancelled(response.json(), signal)) as Results[T]; } catch { signal.throwIfAborted(); throw new SupportingTransportError('response'); }
    await session(); signal.throwIfAborted(); return result;
  } catch (error) { if (deadline.signal.aborted && !options.signal?.aborted) throw new SupportingTransportError('timeout'); throw error; }
  finally { clearTimeout(timer); }
}
