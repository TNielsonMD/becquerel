import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApplication, type ApplicationOptions } from './app';
import type { Diagnostics } from './http';

export function parsePort(value: string | undefined): number {
  if (value === undefined) return 3001;
  if (!/^(0|[1-9][0-9]{0,4})$/.test(value) || Number(value) > 65535) throw new Error('Invalid port configuration.');
  return Number(value);
}

export function parseHost(value: string | undefined): '127.0.0.1' | '0.0.0.0' {
  if (value === undefined || value === '127.0.0.1') return '127.0.0.1';
  if (value === '0.0.0.0') return value;
  throw new Error('Invalid host configuration.');
}

export type BackendOptions = ApplicationOptions & {
  shutdownGraceMs?: number;
  headersTimeoutMs?: number;
  requestTimeoutMs?: number;
  connectionIdleTimeoutMs?: number;
};
function duration(value: number | undefined, fallback: number): number {
  const result = value ?? fallback;
  if (!Number.isSafeInteger(result) || result < 1 || result > 2147483647) throw new Error('Invalid lifecycle timeout.');
  return result;
}

export function createBackend(options: BackendOptions = {}) {
  const diagnostic: Diagnostics = options.diagnostic ?? (() => {});
  const application = createApplication(options);
  const grace = duration(options.shutdownGraceMs, 15000);
  const requestTimeout = duration(options.requestTimeoutMs, 30000);
  const headersTimeout = duration(options.headersTimeoutMs, 10000);
  if (headersTimeout > requestTimeout) throw new Error('Headers timeout exceeds request timeout.');
  const server = createServer({ maxHeaderSize: 20 * 1024, headersTimeout, requestTimeout, connectionsCheckingInterval: 1000 }, application.handler);
  server.keepAliveTimeout = 5000;
  server.setTimeout(duration(options.connectionIdleTimeoutMs, 60000), socket => socket.destroy());
  server.on('checkContinue', application.handler);
  server.on('checkExpectation', application.handler);
  server.on('clientError', (error: NodeJS.ErrnoException, socket) => {
    if (!socket.writable || socket.writableEnded) return socket.destroy();
    const status = error.code === 'HPE_HEADER_OVERFLOW' ? 431 : error.code === 'ERR_HTTP_REQUEST_TIMEOUT' ? 408 : 400;
    const body = JSON.stringify({ error: { code: status === 431 ? 'headers_too_large' : status === 408 ? 'request_timeout' : 'invalid_http', message: 'Request unavailable.' } });
    // A raw timeout response does not finish ServerResponse. Close the read half
    // after flushing so incomplete uploads emit aborted/close without peer cooperation.
    socket.end(`HTTP/1.1 ${status} Request Unavailable\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: ${Buffer.byteLength(body)}\r\nConnection: close\r\nCache-Control: no-store\r\n\r\n${body}`, () => socket.destroy());
  });
  // Never log a raw listener/socket error, which can include deployment details.
  server.on('error', () => diagnostic({ event: 'request_failed', code: 'listener_error' }));
  let started = false;
  let startup: Promise<void> | undefined;
  let closing: Promise<{ forced: boolean }> | undefined;
  return {
    server,
    application,
    async listen(port = 0, host: '127.0.0.1' | '0.0.0.0' = '127.0.0.1'): Promise<AddressInfo> {
      if (started || closing) throw new Error('Backend already started or stopped.');
      if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Invalid listener port.');
      if (host !== '127.0.0.1' && host !== '0.0.0.0') throw new Error('Invalid listener host.');
      started = true;
      startup = new Promise<void>((resolve, reject) => {
        const failed = () => { server.off('listening', listening); reject(new Error('Backend listener unavailable.')); };
        const listening = () => { server.off('error', failed); resolve(); };
        server.once('error', failed); server.once('listening', listening);
        server.listen(port, host);
      });
      await startup;
      const address = server.address() as AddressInfo;
      diagnostic({ event: 'listening', port: address.port });
      return address;
    },
    shutdown(): Promise<{ forced: boolean }> {
      if (closing) return closing;
      application.stopAcceptingRequests();
      diagnostic({ event: 'shutdown_started' });
      closing = (async () => {
        let timer: ReturnType<typeof setTimeout>;
        let cancelTimer: ReturnType<typeof setTimeout>;
        const expired = new Promise<true>(resolve => { timer = setTimeout(() => resolve(true), grace); });
        // Reserve part of the same deadline for cooperative cancellation and its
        // tracked accounting. Noncooperative work remains uncertain at forced exit.
        let cancelled = false;
        cancelTimer = setTimeout(() => {
          cancelled = true;
          application.cancelPendingRequests();
          server.closeAllConnections();
        }, Math.max(1, Math.floor(grace * 0.8)));
        const closed = (async () => {
          if (startup) await startup.catch(() => {});
          if (!server.listening) return;
          await new Promise<void>(resolve => {
            server.close(() => resolve());
            server.closeIdleConnections();
          });
        })();
        const completed = Promise.all([closed, application.drain()]).then(() => false as const);
        const expiredFirst = await Promise.race([completed, expired]);
        const forced = expiredFirst || cancelled;
        clearTimeout(timer!);
        clearTimeout(cancelTimer!);
        if (forced) { application.cancelPendingRequests(); server.closeAllConnections(); await closed; }
        diagnostic({ event: forced ? 'shutdown_forced' : 'shutdown_complete' });
        return { forced };
      })();
      return closing;
    },
  };
}
