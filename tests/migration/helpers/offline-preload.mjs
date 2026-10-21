// Loaded before tsx/application imports. Tests may replace fetch with in-memory doubles;
// the underlying network transports remain blocked even if those doubles delegate.
import net from 'node:net';
import tls from 'node:tls';
import http from 'node:http';
import https from 'node:https';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const attempts = [];
const deny = () => {
  attempts.push('blocked outbound network attempt');
  throw new Error('Migration offline guard: network access is prohibited. Install an in-memory double.');
};
globalThis.fetch = async () => deny();
const originalConnect = net.Socket.prototype.connect;
const tsxPipe = join(tmpdir(), `tsx-${process.geteuid()}`, `${process.ppid}.pipe`);
net.Socket.prototype.connect = function (...args) {
  // tsx notifies its parent over this exact local Unix socket; no TCP exception.
  const first = args[0];
  const options = Array.isArray(first) ? first[0] : first;
  const path = typeof options === 'string' ? options : options?.path;
  if (path === tsxPipe) return originalConnect.apply(this, args);
  return deny();
};
tls.connect = deny;
http.request = deny;
http.get = deny;
https.request = deny;
https.get = deny;
syncBuiltinESMExports();
process.on('exit', () => {
  if (attempts.length) {
    // Do not print URLs, request headers, bodies, or inherited environment values.
    process.stderr.write(`Migration offline guard blocked ${attempts.length} network attempt(s).\n`);
    process.exitCode = 1;
  }
});
