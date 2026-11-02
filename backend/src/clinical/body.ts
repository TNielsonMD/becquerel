import type { IncomingMessage } from 'node:http';

// Covers every 100,000 UTF-16-code-unit report even with maximal JSON escaping
// (600,000 bytes), plus structural syntax and generous representation overhead.
export const IMPRESSION_BODY_LIMIT = 1024 * 1024;
// Give an uploading proxy a bounded chance to finish before Connection: close.
// Discard bytes without retaining them; neither bound changes accepted input size.
const DISPOSAL_BYTES = 2 * 1024 * 1024;
const DISPOSAL_MS = 2000;
function discardOversizedBody(request: IncomingMessage, signal: AbortSignal): Promise<never> {
  return new Promise((_, reject) => {
    let discarded = 0;
    const cleanup = () => {
      clearTimeout(timer); request.pause();
      request.off('data', data); request.off('end', done); request.off('error', done);
      request.off('aborted', abort); signal.removeEventListener('abort', abort);
    };
    const done = () => { cleanup(); reject(new BodyError(413, 'body_too_large')); };
    const abort = () => { cleanup(); reject(new DOMException('Request cancelled.', 'AbortError')); };
    const data = (chunk: Buffer) => { discarded += chunk.length; if (discarded >= DISPOSAL_BYTES) done(); };
    const timer = setTimeout(done, DISPOSAL_MS);
    request.on('data', data); request.once('end', done); request.once('error', done);
    request.once('aborted', abort); signal.addEventListener('abort', abort, { once: true });
    if (request.aborted || signal.aborted) abort();
    else if (request.readableEnded) done();
    else request.resume();
  });
}
export class BodyError extends Error {
  constructor(readonly status: 400 | 413 | 415, readonly code: string) { super('Request unavailable.'); }
}
export function readClinicalJson(request: IncomingMessage, signal: AbortSignal, limit = IMPRESSION_BODY_LIMIT): Promise<unknown> {
  signal.throwIfAborted();
  if (request.headers.expect !== undefined) throw new BodyError(400, 'unexpected_body');
  const encoding = request.headers['content-encoding'];
  if (encoding !== undefined && encoding.toLowerCase() !== 'identity') throw new BodyError(415, 'unsupported_encoding');
  if (Number(request.headers['content-length'] ?? 0) > limit) return discardOversizedBody(request, signal);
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
      if (size > limit) {
        request.pause(); cleanup(); discardOversizedBody(request, signal).catch(reject); return;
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
