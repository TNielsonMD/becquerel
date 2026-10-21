"use client";
import { createClient } from '../supabase/client';
import { learnApiOrigin } from '../learn/browser-transport';
export type ResourceCollection = 'topics' | 'articles';
export type ResourceDestination = ResourceCollection | 'library';
type SessionResult = Awaited<ReturnType<ReturnType<typeof createClient>['auth']['getSession']>>;
export type ResourceTransportDependencies = { apiOrigin?: string; pageOrigin?: string; getSession: () => Promise<SessionResult>; fetch: typeof fetch };
export class ResourceTransportError extends Error {
  constructor(readonly code: 'configuration' | 'session' | 'authentication' | 'membership' | 'network' | 'request' | 'response') { super(code === 'configuration' ? 'Your library backend is not configured.' : code === 'session' || code === 'authentication' ? 'Sign in again to access your library.' : code === 'membership' ? 'Your account is not authorized to access your library.' : 'Your library could not be updated or loaded. Please retry.'); this.name = 'ResourceTransportError'; }
}
/** Fixed operations only: no caller-provided endpoint, cookie relay, or fallback. */
export async function requestResource(destination: ResourceDestination, method: 'GET' | 'POST' | 'DELETE', body: object | undefined, signal: AbortSignal, userId: string, dependencies?: ResourceTransportDependencies): Promise<unknown> {
  signal.throwIfAborted();
  const paths = { topics: '/api/saved-topics', articles: '/api/saved-articles', library: '/api/library' } as const;
  if (!Object.hasOwn(paths, destination) || !['GET', 'POST', 'DELETE'].includes(method) || (destination === 'library' && method !== 'GET') || (method === 'GET' && body !== undefined)) throw new ResourceTransportError('request');
  const deps = dependencies ?? { apiOrigin: process.env.NEXT_PUBLIC_BECQUEREL_API_ORIGIN, pageOrigin: typeof window === 'undefined' ? undefined : window.location.origin, getSession: () => createClient().auth.getSession(), fetch: globalThis.fetch };
  let origin: string;
  try { origin = learnApiOrigin(deps.apiOrigin, deps.pageOrigin); } catch { throw new ResourceTransportError('configuration'); }
  async function session() {
    try {
      const result = await deps.getSession(); signal.throwIfAborted();
      const value = result.data?.session;
      if (result.error || !value?.access_token || value.user.id !== userId || (value.expires_at !== undefined && value.expires_at * 1000 <= Date.now())) throw new Error();
      return value;
    } catch { signal.throwIfAborted(); throw new ResourceTransportError('session'); }
  }
  const current = await session(); signal.throwIfAborted();
  const fetch = deps.fetch;
  let response: Response;
  try { response = await fetch(`${origin}${paths[destination]}`, { method, mode: 'cors', credentials: 'omit', cache: 'no-store', redirect: 'error', signal, headers: { Authorization: `Bearer ${current.access_token}`, ...(method === 'GET' ? {} : { 'Content-Type': 'application/json' }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }); }
  catch { signal.throwIfAborted(); throw new ResourceTransportError('network'); }
  signal.throwIfAborted();
  if (!response.ok) throw new ResourceTransportError(response.status === 401 ? 'authentication' : response.status === 403 ? 'membership' : 'request');
  let result: unknown;
  try { result = await response.json(); } catch { throw new ResourceTransportError('response'); }
  await session(); signal.throwIfAborted(); return result;
}
