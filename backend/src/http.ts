import type { IncomingMessage, ServerResponse } from 'node:http';
import { BearerAuthorizationError } from '../../lib/auth/bearer-user';

export type Diagnostic = { event: 'listening'; port: number } | {
  event: 'request_failed' | 'shutdown_started' | 'shutdown_complete' | 'shutdown_forced' | 'startup_failed';
  code?: string;
};
export type Diagnostics = (event: Diagnostic) => void;

export function json(response: ServerResponse, status: number, body: unknown, allow?: string, cacheControl = 'no-store'): void {
  if (response.destroyed || response.writableEnded) return;
  const content = JSON.stringify(body);
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(content),
    'Cache-Control': cacheControl,
    'X-Content-Type-Options': 'nosniff',
    ...(allow ? { Allow: allow } : {}),
    ...(status >= 400 ? { Connection: 'close' } : {}),
  });
  response.end(content);
}

export function reject(response: ServerResponse, status: number, code: string, allow?: string): void {
  json(response, status, { error: { code, message: 'Request unavailable.' } }, allow);
}

export function authenticationError(response: ServerResponse, error: unknown, diagnostic: Diagnostics): void {
  const known = error instanceof BearerAuthorizationError;
  const code = known ? error.code : 'internal_error';
  diagnostic({ event: 'request_failed', code });
  reject(response, known ? error.status : 500, code);
}

export function authorizationHeader(request: IncomingMessage): string | null {
  let value: string | null = null;
  let count = 0;
  for (let i = 0; i < request.rawHeaders.length; i += 2) {
    if (request.rawHeaders[i].toLowerCase() !== 'authorization') continue;
    count++;
    value = request.rawHeaders[i + 1];
  }
  if (count > 1) throw new BearerAuthorizationError('malformed_credentials', 401);
  return value;
}

export function hasUnexpectedBody(request: IncomingMessage): boolean {
  // No buffering, decoding or draining of arbitrary bodies. Rejection closes the
  // connection after its small response so unread bytes cannot become another request.
  return request.headers['transfer-encoding'] !== undefined ||
    (request.headers['content-length'] !== undefined && request.headers['content-length'] !== '0') ||
    request.headers.expect !== undefined;
}
