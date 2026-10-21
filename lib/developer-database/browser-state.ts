import { requestPrivileged, PrivilegedTransportError } from './browser-transport';
import type { PrivilegedOperation } from './privileged-contracts';
export function createPrivilegedSession(owner: string, send = requestPrivileged) {
  let blocked = false, disposed = false, revision = 0, catalog: unknown, pending: Promise<unknown> | undefined, catalogVersion = 0;
  const controllers = new Set<AbortController>(), listeners = new Set<() => void>();
  const notify = () => { revision++; for (const listener of listeners) listener(); };
  function invalidate() { blocked = true; catalog = undefined; pending = undefined; for (const controller of controllers) controller.abort(); notify(); }
  async function request(operation: PrivilegedOperation, method: string, input?: unknown, signal?: AbortSignal) {
    if (blocked || disposed) throw new PrivilegedTransportError('session');
    const controller = new AbortController(); controllers.add(controller);
    try {
      const response = await send(operation, method, input, owner, signal ? AbortSignal.any([controller.signal, signal]) : controller.signal);
      if (blocked || disposed) throw new PrivilegedTransportError('session');
      return response;
    } catch (error) { if (error instanceof PrivilegedTransportError && ['session', 'permission'].includes(error.code)) invalidate(); throw error; }
    finally { controllers.delete(controller); }
  }
  async function loadCatalog(force = false): Promise<any> {
    if (blocked || disposed) throw new PrivilegedTransportError('session');
    if (!force && catalog !== undefined) return catalog;
    if (!force && pending) return pending;
    const version = ++catalogVersion;
    const work = (async () => { const response = await request('catalog', 'GET'); if (!response.ok) throw new Error('Catalog unavailable.'); const result = await response.json(); if (blocked || disposed) throw new PrivilegedTransportError('session'); if (version === catalogVersion) { catalog = result; notify(); } return result; })();
    pending = work;
    try { return await work; } finally { if (pending === work) pending = undefined; }
  }
  return { owner, request, loadCatalog, invalidate, get blocked() { return blocked; }, get catalog(): any { return catalog; }, getSnapshot: () => revision, subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }, dispose() { disposed = true; invalidate(); listeners.clear(); } };
}
