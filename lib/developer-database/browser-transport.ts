'use client';
import { modelPricingSchema, MODEL_PRICING_BROWSER_MS } from '../member-analytics/model-pricing-contract';
import { consoleQuery, memberAnalyticsQuery } from '../developer-console/contracts';
import { createClient } from '../supabase/client';
import { learnApiOrigin } from '../learn/browser-transport';
import { privilegedPaths, articleQuery, topicQuery, type PrivilegedOperation } from './privileged-contracts';
export class PrivilegedTransportError extends Error {
  constructor(readonly code: 'session' | 'permission' | 'configuration' | 'request' | 'unavailable' | 'uncertain', readonly status?: number) {
    super(code === 'uncertain' ? 'The operation may have completed. Refresh and verify current data before another explicit action.' : code === 'session' ? 'Sign in again to continue.' : code === 'permission' ? 'This operation is not authorized.' : code === 'configuration' ? 'The backend is not configured.' : 'The request could not be completed. Refresh or retry loading.'); this.name = 'PrivilegedTransportError';
  }
}
type SessionResult = { data: { session: { access_token: string; expires_at?: number; user: { id: string } } | null }; error: unknown };
export type PrivilegedDependencies = { apiOrigin?: string; pageOrigin?: string; getSession(): Promise<SessionResult>; fetch: typeof fetch };
function observe<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => { signal.removeEventListener('abort', abort); reject(new DOMException('Request cancelled.', 'AbortError')); };
    signal.addEventListener('abort', abort, { once: true });
    void promise.then(value => { signal.removeEventListener('abort', abort); if (signal.aborted) abort(); else resolve(value); }, error => { signal.removeEventListener('abort', abort); reject(error); });
    if (signal.aborted) abort();
  });
}
/** Fixed privileged routes only. No mutation retry, URL override, cookie or relay. */
export async function requestPrivileged(operation: PrivilegedOperation, method: string, input: unknown, owner: string, signal: AbortSignal, dependencies?: PrivilegedDependencies): Promise<Response> {
  const timeout = new AbortController(), timer = setTimeout(() => timeout.abort(), operation === 'modelPricing' ? MODEL_PRICING_BROWSER_MS : 45_000), combined = AbortSignal.any([signal, timeout.signal]);
  let submitted = false;
  try {
    combined.throwIfAborted();
    if (!Object.hasOwn(privilegedPaths, operation) || !(privilegedPaths[operation].methods as readonly string[]).includes(method)) throw new PrivilegedTransportError('request');
    if (!owner) throw new PrivilegedTransportError('session');
    const deps = dependencies ?? { apiOrigin: process.env.NEXT_PUBLIC_BECQUEREL_API_ORIGIN, pageOrigin: typeof window === 'undefined' ? undefined : window.location.origin, getSession: () => createClient().auth.getSession(), fetch: globalThis.fetch };
    let origin: string; try { origin = learnApiOrigin(deps.apiOrigin, deps.pageOrigin); } catch { throw new PrivilegedTransportError('configuration'); }
    const pricingBody = operation === 'modelPricing' ? JSON.stringify(modelPricingSchema.parse(input)) : undefined;
    let suffix = '';
    if (method === 'GET') {
      if (operation === 'article' || operation === 'topic') { const query = operation === 'article' ? articleQuery.parse(input) : topicQuery.parse(input); suffix = '?' + new URLSearchParams(query).toString(); }
      else if (operation === 'memberAnalytics' || operation === 'console') { const query = operation === 'memberAnalytics' ? memberAnalyticsQuery.parse(input ?? {}) : consoleQuery.parse(input); suffix = '?' + new URLSearchParams(query as Record<string,string>).toString(); }
      else if (input !== undefined) throw new PrivilegedTransportError('request');
    }
    async function session() {
      try { const result = await observe(deps.getSession(), combined); combined.throwIfAborted(); const session = result.data?.session; if (result.error || !session?.access_token || session.user.id !== owner || (session.expires_at !== undefined && session.expires_at * 1000 <= Date.now())) throw new Error(); return session; }
      catch { combined.throwIfAborted(); throw new PrivilegedTransportError('session'); }
    }
    const current = await session(); combined.throwIfAborted(); submitted = method !== 'GET';
    const fetch = deps.fetch;
    const response = await observe(fetch(origin + privilegedPaths[operation].path + suffix, { method, mode: 'cors', credentials: 'omit', cache: 'no-store', redirect: 'error', signal: combined, headers: { Authorization: `Bearer ${current.access_token}`, ...(method !== 'GET' ? { 'Content-Type': 'application/json' } : {}) }, ...(method !== 'GET' ? { body: pricingBody ?? JSON.stringify(input) } : {}) }), combined);
    if (response.status === 401) throw new PrivilegedTransportError('session', 401);
    if (response.status === 403) throw new PrivilegedTransportError('permission', 403);
    if (response.status >= 500) throw new PrivilegedTransportError(submitted ? 'uncertain' : 'unavailable', response.status);
    const result = await observe(response.json(), combined);
    if (!result || typeof result !== 'object' || Array.isArray(result)) throw new PrivilegedTransportError(submitted ? 'uncertain' : 'unavailable');
    if (response.ok && ((operation === 'catalog' && !('catalog' in result && typeof result.canEditMappings === 'boolean')) || (operation === 'corpus' && method === 'GET' && !(Array.isArray(result.rows) && result.taxonomy && typeof result.coverageTarget === 'number')) || (operation === 'article' && !('article' in result)) || (operation === 'topic' && !('topic' in result)) || (operation === 'mapping' && !result.mapping))) throw new PrivilegedTransportError('unavailable');
    if (operation === 'modelPricing') {
      if (response.ok) {
        if (Object.keys(result).sort().join(',') !== 'ok,updated' || result.ok !== true || !Number.isSafeInteger(result.updated) || result.updated < 0) throw new PrivilegedTransportError('uncertain');
      } else {
        // Only confirmed pre-mutation/business rejections may be retried after correction.
        const code = result.error?.code;
        if (response.status !== 400 || !['pricing_duplicate', 'pricing_validation', 'invalid_json', 'unexpected_query'].includes(code)) throw new PrivilegedTransportError('uncertain');
        result.error = code === 'pricing_duplicate' ? 'Price could not be saved. This model and effective date may already exist.' : 'Check the model, UTC date and nonnegative prices.';
      }
    }
    await session(); combined.throwIfAborted();
    return Response.json(result, { status: response.status });
  } catch (error) {
    if (error instanceof PrivilegedTransportError) throw error;
    if (submitted) throw new PrivilegedTransportError('uncertain');
    combined.throwIfAborted(); throw new PrivilegedTransportError('unavailable');
  } finally { clearTimeout(timer); }
}
