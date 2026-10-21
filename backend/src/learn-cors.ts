import type { IncomingMessage, ServerResponse } from 'node:http';
import { reject } from './http';

export function learnCorsOrigins(values: readonly string[]): ReadonlySet<string> {
  if (values.length > 16) throw new Error('Invalid Learn frontend origins.');
  return new Set(values.map(value => {
    try {
      const url = new URL(value), loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
      if (value !== url.origin || url.hostname.includes('*') || url.username || url.password || (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback))) throw new Error();
      return url.origin;
    } catch { throw new Error('Invalid Learn frontend origins.'); }
  }));
}
/** Learn only, before auth/body/model/accounting. CORS never grants authorization. */
export function handleLearnCors(request: IncomingMessage, response: ServerResponse, allowed: ReadonlySet<string>): boolean {
  const origin = request.headers.origin;
  response.setHeader('Vary', 'Origin');
  if (origin === undefined && request.method !== 'OPTIONS') return true;
  if (typeof origin !== 'string' || !allowed.has(origin)) { reject(response, 403, 'origin_denied'); return false; }
  response.setHeader('Access-Control-Allow-Origin', origin);
  response.setHeader('Access-Control-Expose-Headers', 'Server-Timing, X-Becquerel-Trace-ID');
  if (request.method !== 'OPTIONS') return true;
  const method = request.headers['access-control-request-method'], raw = request.headers['access-control-request-headers'];
  const headers = typeof raw === 'string' ? raw.split(',').map(header => header.trim().toLowerCase()) : [];
  if (method !== 'POST' || !headers.length || new Set(headers).size !== headers.length || headers.some(header => !['authorization', 'content-type'].includes(header)) || request.headers['access-control-request-private-network'] !== undefined) {
    reject(response, 400, 'invalid_preflight'); return false;
  }
  response.writeHead(204, { 'Cache-Control': 'no-store', 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'authorization, content-type', Vary: 'Origin, Access-Control-Request-Method, Access-Control-Request-Headers' });
  response.end(); return false;
}
