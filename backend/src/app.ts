import { handleLearnCors, learnCorsOrigins } from './learn-cors';
import type { RequestListener } from 'node:http';
import { requireBearerAuthorizedUser, type BearerDependencies } from '../../lib/auth/bearer-user';
import { review, reviewOperationId } from './routes/review';
import { learn } from './routes/learn';
import { impression } from './routes/impression';
import { afterResponseScheduler } from './clinical/accounting';
import { authenticationError, authorizationHeader, hasUnexpectedBody, json, reject, type Diagnostics } from './http';

export type ApplicationOptions = {
  authDependencies?: BearerDependencies;
  authenticationDeadlineMs?: number;
  impressionDeadlineMs?: number;
  reviewDeadlineMs?: number;
  learnAllowedOrigins?: readonly string[];
  learnDeadlineMs?: number;
  learnGenerationDeadlineMs?: number;
  diagnostic?: Diagnostics;
};

export function createApplication(options: ApplicationOptions = {}) {
  const diagnostic = options.diagnostic ?? (() => {});
  const deadline = options.authenticationDeadlineMs ?? 10000;
  if (!Number.isSafeInteger(deadline) || deadline < 1 || deadline > 2147483647) throw new Error('Invalid authentication deadline.');
  // SDK defaults: 10 minutes/attempt and two retries. Preserve that configuration;
  // allow its full ~30 minute budget plus body/auth/transport margin.
  const clinicalDeadline = options.impressionDeadlineMs ?? 32 * 60 * 1000;
  if (!Number.isSafeInteger(clinicalDeadline) || clinicalDeadline < 1 || clinicalDeadline > 2147482647) throw new Error('Invalid impression deadline.');
  const reviewDeadline = options.reviewDeadlineMs ?? 32 * 60 * 1000;
  if (!Number.isSafeInteger(reviewDeadline) || reviewDeadline < 1 || reviewDeadline > 2147482647) throw new Error('Invalid review deadline.');
  // Complete JSON needs a margin below App Service's ~240-second idle boundary.
  const learnDeadline = options.learnDeadlineMs === undefined ? 180_000 : options.learnDeadlineMs;
  const learnGenerationDeadline = options.learnGenerationDeadlineMs === undefined ? 180_000 : options.learnGenerationDeadlineMs;
  for (const value of [learnDeadline, learnGenerationDeadline]) {
    if (!Number.isSafeInteger(value) || value < 1 || value > 180_000) throw new Error('Invalid Learn deadline.');
  }
  const learnOrigins = learnCorsOrigins(options.learnAllowedOrigins ?? (process.env.BECQUEREL_LEARN_ALLOWED_ORIGINS?.split(',').map(value => value.trim()).filter(Boolean) ?? []));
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
    const isReview = path === '/api/review';
    const isLearn = path === '/api/learn';
    const clinical = path === '/api/impression' || isReview || isLearn;
    const requestDeadline = isLearn ? learnDeadline : isReview ? reviewDeadline : clinicalDeadline;
    if (path !== '/health' && path !== '/auth/me' && !clinical) return reject(response, 404, 'not_found');
    if (isLearn && !handleLearnCors(request, response, learnOrigins)) return;
    const method = clinical ? 'POST' : 'GET';
    if (request.method !== method) return reject(response, 405, 'method_not_allowed', method);
    if (!clinical && hasUnexpectedBody(request)) return reject(response, 400, 'unexpected_body');
    if (clinical) request.pause(); // Authenticate before consuming bounded Node stream buffers.
    let header: string | null;
    try { header = authorizationHeader(request); }
    catch (error) { authenticationError(response, error, diagnostic); return; }
    if (path === '/health') return json(response, 200, { status: 'ok' });
    // Each admitted clinical request contributes tracked work until accounting ends.
    // Refuse overload before authentication/model effects; no dropped accounting queue.
    if (clinical && work.size >= 128) return reject(response, 503, 'backend_busy');

    const controller = new AbortController();
    controllers.add(controller);
    const authorization = track(requireBearerAuthorizedUser(header, options.authDependencies, controller.signal));
    // Abort supported transports and prevent later policy steps; retain any
    // non-cooperative operation in tracked work until it actually settles.
    let phase: 'authentication' | 'impression' | 'review' | 'learn' = 'authentication';
    let expire!: () => void;
    let timer!: ReturnType<typeof setTimeout>;
    let disconnect!: () => void;
    const ended = new Promise<'disconnected' | 'deadline'>(resolve => {
      expire = () => { resolve('deadline'); controller.abort(phase === 'authentication' ? 'authentication_timeout' : phase === 'learn' ? 'learn_timeout' : phase === 'review' ? 'review_timeout' : 'impression_timeout'); };
      timer = setTimeout(expire, deadline);
      disconnect = () => { resolve('disconnected'); if (!response.writableEnded) controller.abort('client_disconnect'); };
      response.once('close', disconnect);
      request.once('aborted', disconnect);
    });
    const pipeline = track((async () => {
      const user = await authorization;
      if (!clinical) return { user };
      controller.signal.throwIfAborted();
      phase = isLearn ? 'learn' : isReview ? 'review' : 'impression'; clearTimeout(timer); timer = setTimeout(expire, requestDeadline);
      if (isReview) {
        try { reviewOperationId(request); } catch { return { result: Response.json({ error: { code: 'invalid_trace_id', message: 'Request unavailable.' } }, { status: 400 }) }; }
      }
      const socket = request.socket;
      const previousTimeout = socket.timeout ?? 0;
      socket.setTimeout(requestDeadline + 1000);
      const restoreTimeout = () => { response.off('finish', restoreTimeout); response.off('close', restoreTimeout); if (!socket.destroyed) socket.setTimeout(previousTimeout); };
      response.once('finish', restoreTimeout); response.once('close', restoreTimeout);
      const schedule = afterResponseScheduler(response, track, diagnostic);
      const result = isLearn
        ? await learn(request, user, controller.signal, schedule, diagnostic, learnGenerationDeadline)
        : await (isReview ? review : impression)(request, user.authUser.id, controller.signal, schedule, diagnostic);
      return { result };
    })());
    // Keep the controller registered for the complete pipeline, not just authentication.
    void pipeline.then(() => controllers.delete(controller), () => controllers.delete(controller));
    const operation = (async () => {
      try {
        const result = await Promise.race([pipeline, ended]);
        if (result === 'disconnected') return;
        if (result === 'deadline') return reject(response, phase === 'authentication' ? 503 : 504, phase === 'authentication' ? 'authentication_timeout' : phase === 'learn' ? 'learn_timeout' : phase === 'review' ? 'review_timeout' : 'impression_timeout');
        if (result.result !== undefined) {
          for (const name of ['Server-Timing', 'X-Becquerel-Trace-ID']) {
            const value = result.result.headers.get(name); if (value) response.setHeader(name, value);
          }
          json(response, result.result.status, await result.result.json(), undefined, 'no-store, max-age=0');
        } else json(response, 200, {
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
        response.removeListener('close', disconnect); request.removeListener('aborted', disconnect);
      }
    })();
    track(operation);
  };
  return {
    handler,
    stopAcceptingRequests() { stopping = true; },
    cancelPendingRequests() { for (const controller of controllers) controller.abort('server_shutdown'); },
    pendingWork: () => work.size,
    async drain() { while (work.size) await Promise.allSettled([...work]); },
  };
}
