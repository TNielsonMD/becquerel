import type { IncomingMessage, ServerResponse } from 'node:http';
import { reject } from './http';
/** Restricted to saved-resource routes by the dispatcher. No credential cookies. */
export function handleResourceCors(request: IncomingMessage, response: ServerResponse, allowed: ReadonlySet<string>, library: boolean): boolean {
  response.setHeader('Vary', 'Origin');
  const origin = request.headers.origin;
  if (origin === undefined && request.method !== 'OPTIONS') return true;
  if (typeof origin !== 'string' || !allowed.has(origin)) { reject(response, 403, 'origin_denied'); return false; }
  response.setHeader('Access-Control-Allow-Origin', origin);
  if (request.method !== 'OPTIONS') return true;
  const methods = library ? ['GET'] : ['GET', 'POST', 'DELETE'];
  const method = request.headers['access-control-request-method'];
  const raw = request.headers['access-control-request-headers'];
  const headers = typeof raw === 'string' ? raw.split(',').map(value => value.trim().toLowerCase()) : [];
  if (typeof method !== 'string' || !methods.includes(method) || !headers.includes('authorization') || new Set(headers).size !== headers.length || headers.some(value => !['authorization', 'content-type'].includes(value)) || request.headers['access-control-request-private-network'] !== undefined) { reject(response, 400, 'invalid_preflight'); return false; }
  response.writeHead(204, { 'Cache-Control': 'no-store', 'Access-Control-Allow-Methods': methods.join(', '), 'Access-Control-Allow-Headers': 'authorization, content-type', Vary: 'Origin, Access-Control-Request-Method, Access-Control-Request-Headers' }); response.end(); return false;
}
