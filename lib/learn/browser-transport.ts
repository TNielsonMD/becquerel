"use client";
import { z } from 'zod';
import { createClient } from '../supabase/client';
import { normalizeTopicKey } from './topicKeys';
import type { LearnResponse } from '../types';
export type LearnFailure = 'configuration' | 'invalid_topic' | 'session' | 'authentication' | 'membership' | 'network' | 'timeout' | 'generation' | 'invalid_response';
const messages: Record<LearnFailure, string> = {
  configuration: 'Learn is unavailable until its backend is configured.', invalid_topic: 'This Learn link does not contain a valid topic.', session: 'Sign in again to load Learn content.',
  authentication: 'Your session could not be verified. Sign in again.', membership: 'Your account is not currently authorized to use Learn.', network: 'The Learn backend could not be reached. Please retry.',
  timeout: 'Learn took too long to respond. Please retry.', generation: 'Learning content could not be loaded. Please retry.', invalid_response: 'The Learn backend returned an invalid response. Please retry.',
};
export class LearnTransportError extends Error {
  constructor(readonly code: LearnFailure) { super(messages[code]); this.name = 'LearnTransportError'; }
}
export function learnApiOrigin(value: string | undefined, pageOrigin?: string): string {
  try {
    if (!value || value.length > 2048) throw new Error();
    const url = new URL(value), loopback = (host: string) => ['localhost', '127.0.0.1', '[::1]'].includes(host);
    const localPage = pageOrigin ? loopback(new URL(pageOrigin).hostname) : process.env.NODE_ENV !== 'production';
    if (url.hostname.includes('*') || url.username || url.password || url.pathname !== '/' || url.search || url.hash || !['https:', 'http:'].includes(url.protocol)) throw new Error();
    if (url.protocol !== 'https:' && !(loopback(url.hostname) && localPage)) throw new Error();
    if (pageOrigin && url.origin === new URL(pageOrigin).origin) throw new Error();
    return url.origin;
  } catch { throw new LearnTransportError('configuration'); }
}
export function learnTopicIdentity(values: readonly string[]): string[] {
  if (!Array.isArray(values) || !values.length || values.length > 4 || values.some(value => typeof value !== 'string' || !value.length || value.length > 120)) throw new LearnTransportError('invalid_topic');
  const keys = [...new Set(values.map(normalizeTopicKey))];
  if (keys.some(key => !/^[a-z]+(?:_[a-z]+)*$/.test(key))) throw new LearnTransportError('invalid_topic');
  return keys;
}
const reference = z.object({ source: z.enum(['radiographics', 'radiopaedia']), title: z.string(), url: z.string() }).passthrough();
const responseSchema = z.object({
  topics: z.array(z.object({ id: z.string(), topicKey: z.string(), title: z.string(), associations: z.array(z.object({ finding: z.string(), status: z.enum(['reported_present', 'reported_absent', 'review_if_relevant']) }).passthrough()), imagingPearls: z.array(z.string()), mimics: z.array(z.string()), managementImplications: z.array(z.string()), boardPearl: z.string().nullable(), references: z.array(reference) }).passthrough()).min(1).max(4),
  cache: z.object({ hits: z.number().int().nonnegative(), misses: z.number().int().nonnegative() }).passthrough(),
  suggestedReading: z.array(z.object({ id: z.string(), saveKey: z.string(), source: z.enum(['radiographics', 'radiopaedia', 'acr']), sourceLabel: z.string(), title: z.string(), summary: z.string().nullable(), abstractExcerpt: z.string().nullable(), publicationYear: z.number().nullable(), url: z.string(), matchedTopicKey: z.string().nullable(), matchedTopicTitle: z.string().nullable(), radiopaediaMappingId: z.string().optional(), radiopaediaStatus: z.enum(['candidate', 'verified']).optional(), canManageMapping: z.boolean().optional() }).passthrough()).optional(),
}).passthrough();
type SessionResult = { data: { session: { access_token: string; expires_at?: number; user: { id: string } } | null }; error: unknown };
export type LearnBrowserDependencies = { apiOrigin?: string; pageOrigin?: string; getSession: () => Promise<SessionResult>; fetch: typeof fetch };
/** Browser identity is only a stale-response guard; the backend verifies the token. */
export async function requestBrowserLearn(values: readonly string[], signal: AbortSignal, expectedUserId: string, dependencies?: LearnBrowserDependencies): Promise<LearnResponse> {
  signal.throwIfAborted(); const keys = learnTopicIdentity(values);
  const deps = dependencies ?? { apiOrigin: process.env.NEXT_PUBLIC_BECQUEREL_API_ORIGIN, pageOrigin: typeof window === 'undefined' ? undefined : window.location.origin, getSession: () => createClient().auth.getSession(), fetch: globalThis.fetch };
  const origin = learnApiOrigin(deps.apiOrigin, deps.pageOrigin);
  async function session() {
    try {
      const result = await deps.getSession(); signal.throwIfAborted(); const value = result.data?.session;
      if (result.error || !value?.access_token || value.user.id !== expectedUserId || (value.expires_at !== undefined && value.expires_at * 1000 <= Date.now())) throw new LearnTransportError('session');
      return value;
    } catch { signal.throwIfAborted(); throw new LearnTransportError('session'); }
  }
  const current = await session(); signal.throwIfAborted(); const fetch = deps.fetch;
  let response: Response;
  try { response = await fetch(`${origin}/api/learn`, { method: 'POST', mode: 'cors', credentials: 'omit', redirect: 'error', cache: 'no-store', signal, headers: { Authorization: `Bearer ${current.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ topicKeys: keys }) }); }
  catch { signal.throwIfAborted(); throw new LearnTransportError('network'); }
  signal.throwIfAborted();
  if (!response.ok) throw new LearnTransportError(response.status === 401 ? 'authentication' : response.status === 403 ? 'membership' : response.status === 504 ? 'timeout' : 'generation');
  let result: LearnResponse;
  try { result = responseSchema.parse(await response.json()); if (JSON.stringify(result.topics.map(topic => topic.topicKey)) !== JSON.stringify(keys)) throw new Error(); }
  catch { signal.throwIfAborted(); throw new LearnTransportError('invalid_response'); }
  await session(); signal.throwIfAborted(); return result;
}
