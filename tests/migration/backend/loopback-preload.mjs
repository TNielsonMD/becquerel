// Backend-only isolation: retain the existing guard and allow raw TCP solely to
// ephemeral loopback ports explicitly registered by the local HTTP test harness.
import net from 'node:net';
import { syncBuiltinESMExports } from 'node:module';
const originalConnect = net.Socket.prototype.connect;
await import('../helpers/offline-preload.mjs');
const guardedConnect = net.Socket.prototype.connect;
const ports = new Set();
export function allowBackendPort(port) {
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid test listener port.');
  ports.add(port);
  return () => ports.delete(port);
}
net.Socket.prototype.connect = function (...args) {
  const first = args[0];
  const options = Array.isArray(first) ? first[0] : first;
  if (options && typeof options === 'object' && options.host === '127.0.0.1' && ports.has(options.port) && !options.path) {
    return originalConnect.apply(this, args);
  }
  return guardedConnect.apply(this, args);
};
syncBuiltinESMExports();
