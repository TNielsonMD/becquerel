import type { IncomingMessage } from 'node:http';

// Covers every 100,000 UTF-16-code-unit report even with maximal JSON escaping
// (600,000 bytes), plus structural syntax and generous representation overhead.
export const IMPRESSION_BODY_LIMIT = 1024 * 1024;
export class BodyError extends Error {
  constructor(readonly status: 400 | 413 | 415, readonly code: string) { super('Request unavailable.'); }
}
export function readClinicalJson(request: IncomingMessage, signal: AbortSignal): Promise<unknown> {
  signal.throwIfAborted();
  if (request.headers.expect !== undefined) throw new BodyError(400, 'unexpected_body');
  const encoding = request.headers['content-encoding'];
  if (encoding !== undefined && encoding.toLowerCase() !== 'identity') throw new BodyError(415, 'unsupported_encoding');
  if (Number(request.headers['content-length'] ?? 0) > IMPRESSION_BODY_LIMIT) throw new BodyError(413, 'body_too_large');
  // Preserve the legacy Request.json() behavior: Content-Type is not a JSON gate.
  return new Promise((resolve, reject) => {
    let size = 0;
    let chunks: Buffer[] = [];
    const cleanup = () => {
      request.off('data', data); request.off('end', end); request.off('aborted', abort);
      request.off('error', failed); signal.removeEventListener('abort', abort);
      chunks = [];
    };
    const failed = () => { cleanup(); reject(new BodyError(400, 'invalid_body')); };
    const abort = () => { request.pause(); cleanup(); reject(new DOMException('Request cancelled.', 'AbortError')); };
    const data = (chunk: Buffer) => {
      size += chunk.length;
      if (size > IMPRESSION_BODY_LIMIT) {
        request.pause(); cleanup(); reject(new BodyError(413, 'body_too_large')); return;
      }
      chunks.push(chunk);
    };
    const end = () => {
      try { const value = JSON.parse(new TextDecoder().decode(Buffer.concat(chunks, size))); cleanup(); resolve(value); }
      catch { failed(); }
    };
    request.on('data', data); request.once('end', end); request.once('aborted', abort);
    request.once('error', failed); signal.addEventListener('abort', abort, { once: true });
    if (request.aborted || signal.aborted) abort(); else request.resume();
  });
}
