import type { RequestListener } from 'node:http';
import { requireBearerAuthorizedUser, type BearerDependencies } from '../../lib/auth/bearer-user';
import { authenticationError, authorizationHeader, hasUnexpectedBody, json, reject, type Diagnostics } from './http';

export type ApplicationOptions = {
  authDependencies?: BearerDependencies;
  authenticationDeadlineMs?: number;
  diagnostic?: Diagnostics;
};

export function createApplication(options: ApplicationOptions = {}) {
  const diagnostic = options.diagnostic ?? (() => {});
  const deadline = options.authenticationDeadlineMs ?? 10000;
  if (!Number.isSafeInteger(deadline) || deadline < 1 || deadline > 2147483647) throw new Error('Invalid authentication deadline.');
  const controllers = new Set<AbortController>();
  const work = new Set<Promise<unknown>>();
  let stopping = false;
  function track<T>(promise: Promise<T>): Promise<T> {
    work.add(promise);
    // Observe both outcomes without creating an unhandled rejecting finally chain.
    void promise.then(() => work.delete(promise), () => work.delete(promise));
    return promise;
  }
  const handler: RequestListener = (request, response) => {
    if (stopping) return reject(response, 503, 'shutting_down');
    const path = (request.url ?? '').split('?')[0];
    if (path !== '/health' && path !== '/auth/me') return reject(response, 404, 'not_found');
    if (request.method !== 'GET') return reject(response, 405, 'method_not_allowed', 'GET');
    if (hasUnexpectedBody(request)) return reject(response, 400, 'unexpected_body');
    let header: string | null;
    try { header = authorizationHeader(request); }
    catch (error) { authenticationError(response, error, diagnostic); return; }
    if (path === '/health') return json(response, 200, { status: 'ok' });

    const controller = new AbortController();
    controllers.add(controller);
    const authorization = track(requireBearerAuthorizedUser(header, options.authDependencies, controller.signal));
    void authorization.then(() => controllers.delete(controller), () => controllers.delete(controller));
    // Abort supported transports and prevent later policy steps; retain any
    // non-cooperative operation in tracked work until it actually settles.
    let timer!: ReturnType<typeof setTimeout>;
    let disconnect!: () => void;
    const ended = new Promise<'disconnected' | 'deadline'>(resolve => {
      timer = setTimeout(() => { resolve('deadline'); controller.abort(); }, deadline);
      disconnect = () => { resolve('disconnected'); if (!response.writableEnded) controller.abort(); };
      response.once('close', disconnect);
    });
    const operation = (async () => {
      try {
        const result = await Promise.race([
          authorization.then(user => ({ user })),
          ended,
        ]);
        if (result === 'disconnected') return;
        if (result === 'deadline') return reject(response, 503, 'authentication_timeout');
        json(response, 200, {
          userId: result.user.authUser.id,
          approvedMember: true,
          permissions: {
            canManageSecondLookCatalog: result.user.permissions.canManageSecondLookCatalog,
            canManageRadiopaedia: result.user.permissions.canManageRadiopaedia,
          },
        });
      } catch (error) {
        authenticationError(response, error, diagnostic);
      } finally {
        clearTimeout(timer);
        response.removeListener('close', disconnect);
      }
    })();
    track(operation);
  };
  return {
    handler,
    stopAcceptingRequests() { stopping = true; },
    cancelPendingAuthentication() { for (const controller of controllers) controller.abort(); },
    pendingWork: () => work.size,
    async drain() { while (work.size) await Promise.allSettled([...work]); },
  };
}
