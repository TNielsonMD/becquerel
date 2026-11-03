import {primaryStream} from './clinical/primary-stream';
import {PRIMARY_STREAM_TYPE} from '../../lib/clinical/stream-contract';
import { MODEL_PRICING_DEADLINE_MS } from '../../lib/member-analytics/model-pricing-contract';
import {handlePrimaryCors} from './primary-cors';
import { becqi } from './routes/becqi';
import { writeBecqiResponse } from './streaming';
import { privilegedRoute } from './routes/privileged';
import { privilegedPaths, type PrivilegedOperation } from '../../lib/developer-database/privileged-contracts';
import { handlePrivilegedCors } from './privileged-cors';
import { supportingRoute } from './routes/supporting';
import { supportingPaths, type SupportingOperation } from '../../lib/supporting/contracts';
import { handleResourceCors } from './resource-cors';
import { resourceRoute } from './routes/saved-resources';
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
  primaryAllowedOrigins?: readonly string[];
  becqiAllowedOrigins?: readonly string[];
  becqiDeadlineMs?: number;
  authenticationDeadlineMs?: number;
  impressionDeadlineMs?: number;
  reviewDeadlineMs?: number;
  developerAllowedOrigins?: readonly string[];
  developerDeadlineMs?: number;
  modelPricingDeadlineMs?: number;
  supportAllowedOrigins?: readonly string[];
  feedbackDeadlineMs?: number;
  interactionDeadlineMs?: number;
  searchDeadlineMs?: number;
  resourceAllowedOrigins?: readonly string[];
  resourceDeadlineMs?: number;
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
  const resourceOrigins = learnCorsOrigins(options.resourceAllowedOrigins ?? (process.env.BECQUEREL_RESOURCE_ALLOWED_ORIGINS?.split(',').map(value => value.trim()).filter(Boolean) ?? []));
  const resourceDeadline = options.resourceDeadlineMs ?? 10_000;
  if (!Number.isSafeInteger(resourceDeadline) || resourceDeadline < 1 || resourceDeadline > 60_000) throw new Error('Invalid saved-resource deadline.');
  const supportOrigins = learnCorsOrigins(options.supportAllowedOrigins ?? (process.env.BECQUEREL_SUPPORT_ALLOWED_ORIGINS?.split(',').map(value => value.trim()).filter(Boolean) ?? []));
  const supportDeadlines = { feedback: options.feedbackDeadlineMs ?? 10_000, interaction: options.interactionDeadlineMs ?? 10_000, search: options.searchDeadlineMs ?? 60_000 };
  for (const [operation, value] of Object.entries(supportDeadlines)) {
    if (!Number.isSafeInteger(value) || value < 1 || value > (operation === 'search' ? 180_000 : 60_000)) throw new Error('Invalid supporting operation deadline.');
  }
  const developerOrigins = learnCorsOrigins(options.developerAllowedOrigins ?? (process.env.BECQUEREL_DEVELOPER_ALLOWED_ORIGINS?.split(',').map(value => value.trim()).filter(Boolean) ?? []));
  const developerDeadline = options.developerDeadlineMs ?? 30_000;
  if (!Number.isSafeInteger(developerDeadline) || developerDeadline < 1 || developerDeadline > 60_000) throw new Error('Invalid privileged deadline.');
  const pricingDeadline = options.modelPricingDeadlineMs ?? MODEL_PRICING_DEADLINE_MS;
  if (!Number.isSafeInteger(pricingDeadline) || pricingDeadline < 1 || pricingDeadline > MODEL_PRICING_DEADLINE_MS) throw new Error('Invalid model pricing deadline.');
  const becqiOrigins=learnCorsOrigins(options.becqiAllowedOrigins??(process.env.BECQUEREL_BECQI_ALLOWED_ORIGINS?.split(',').map(v=>v.trim()).filter(Boolean)??[]));
  const becqiDeadline=options.becqiDeadlineMs??240_000;
  if(!Number.isSafeInteger(becqiDeadline)||becqiDeadline<1||becqiDeadline>240_000)throw new Error('Invalid Becqi deadline.');
  const primaryOrigins=learnCorsOrigins(options.primaryAllowedOrigins??(process.env.BECQUEREL_PRIMARY_ALLOWED_ORIGINS?.split(',').map(v=>v.trim()).filter(Boolean)??[]));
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
    const path = (request.url ?? '').split('?')[0];
    const privileged = (Object.keys(privilegedPaths) as PrivilegedOperation[]).find(operation => privilegedPaths[operation].path === path);
    const support = (Object.keys(supportingPaths) as SupportingOperation[]).find(operation => supportingPaths[operation] === path);
    const primary=path==='/api/review'||path==='/api/impression';
    if(primary&&!handlePrimaryCors(request,response,primaryOrigins))return;
    const resource = path === '/api/saved-topics' ? 'topics' : path === '/api/saved-articles' ? 'articles' : path === '/api/library' ? 'library' : null;
    if (path === '/api/learn' && !handleLearnCors(request, response, learnOrigins)) return;
    if (resource && !handleResourceCors(request, response, resourceOrigins, resource === 'library')) return;
    if (stopping) {
      // Route-family CORS must run before shutdown rejection, without admitting work.
      if(path==='/api/becqi'&&!handlePrivilegedCors(request,response,becqiOrigins,['POST']))return;
      if (privileged && !handlePrivilegedCors(request, response, developerOrigins, privilegedPaths[privileged].methods)) return;
      if (support && request.method === 'POST' && !handleLearnCors(request, response, supportOrigins)) return;
      return reject(response, 503, 'shutting_down');
    }
    const supportTimeout = support === 'interaction' ? 'interaction_timeout' : support === 'search' ? 'search_timeout' : 'feedback_timeout';
    const isBecqi=path==='/api/becqi';
    const isReview = path === '/api/review';
    const isLearn = path === '/api/learn';
    const clinical = path === '/api/impression' || isReview || isLearn || isBecqi;
    const requestDeadline = isLearn ? learnDeadline : isReview ? reviewDeadline : clinicalDeadline;
    if (path !== '/health' && path !== '/auth/me' && !clinical && !resource && !support && !privileged) return reject(response, 404, 'not_found');
    if(isBecqi&&!handlePrivilegedCors(request,response,becqiOrigins,['POST']))return;
    if(isBecqi&&(request.url??'').includes('?'))return reject(response,400,'unexpected_query');
    if (privileged && !handlePrivilegedCors(request, response, developerOrigins, privilegedPaths[privileged].methods)) return;
    if (support && !handleLearnCors(request, response, supportOrigins)) return;
    if (support && (request.url ?? '').includes('?')) return reject(response, 400, 'unexpected_query');
    if (resource && (request.url ?? '').includes('?')) return reject(response, 400, 'unexpected_query');
    const method = privileged ? privilegedPaths[privileged].methods.join(', ') : resource ? resource === 'library' ? 'GET' : 'GET, POST, DELETE' : clinical || support ? 'POST' : 'GET';
    if (!method.split(', ').includes(request.method ?? '')) return reject(response, 405, 'method_not_allowed', method);
    if (!clinical && !support && (!privileged || request.method === 'GET') && (!resource || request.method === 'GET') && hasUnexpectedBody(request)) return reject(response, 400, 'unexpected_body');
    if ((privileged && request.method !== 'GET') || clinical || support || (resource && request.method !== 'GET')) request.pause(); // Authenticate before consuming bounded Node stream buffers.
    let header: string | null;
    try { header = authorizationHeader(request); }
    catch (error) { authenticationError(response, error, diagnostic); return; }
    if (path === '/health') return json(response, 200, { status: 'ok' });
    // Each admitted clinical request contributes tracked work until accounting ends.
    // Refuse overload before authentication/model effects; no dropped accounting queue.
    if ((clinical || resource || support || privileged) && work.size >= 128) return reject(response, 503, 'backend_busy');

    const accept = request.headers.accept;
    const streaming = primary && accept === PRIMARY_STREAM_TYPE;
    if(primary && accept !== undefined && !streaming && !['*/*','application/json'].includes(accept))return reject(response,406,'unsupported_protocol');
    let writer:ReturnType<typeof primaryStream>|undefined;
    const controller = new AbortController();
    controllers.add(controller);
    const authorization = track(requireBearerAuthorizedUser(header, options.authDependencies, controller.signal));
    // Abort supported transports and prevent later policy steps; retain any
    // non-cooperative operation in tracked work until it actually settles.
    let phase: 'becqi' | 'authentication' | 'impression' | 'review' | 'learn' | 'resource' | 'support' | 'privileged' = 'authentication';
    let expire!: () => void;
    let timer!: ReturnType<typeof setTimeout>;
    let disconnect!: () => void;
    const ended = new Promise<'disconnected' | 'deadline'>(resolve => {
      expire = () => { resolve('deadline'); controller.abort(phase === 'authentication' ? 'authentication_timeout' : phase === 'becqi' ? 'becqi_timeout' : phase === 'privileged' ? 'privileged_timeout' : phase === 'support' ? supportTimeout : phase === 'resource' ? 'resource_timeout' : phase === 'learn' ? 'learn_timeout' : phase === 'review' ? 'review_timeout' : 'impression_timeout'); };
      timer = setTimeout(expire, deadline);
      disconnect = () => { resolve('disconnected'); if (!response.writableEnded) controller.abort('client_disconnect'); };
      response.once('close', disconnect);
      request.once('aborted', disconnect);
    });
    const pipeline = track((async () => {
      const user = await authorization;
      if (!clinical && !resource && !support && !privileged) return { user };
      if(isBecqi){
        controller.signal.throwIfAborted();phase='becqi';clearTimeout(timer);timer=setTimeout(expire,becqiDeadline);
        const socket=request.socket,previous=socket.timeout??0;socket.setTimeout(becqiDeadline+1000);
        const restore=()=>{response.off('finish',restore);response.off('close',restore);if(!socket.destroyed)socket.setTimeout(previous);};response.once('finish',restore);response.once('close',restore);
        const result=await becqi(request,user.authUser.id,controller.signal,afterResponseScheduler(response,track,diagnostic,controller.signal),track,becqiDeadline);
        await writeBecqiResponse(result,response,controller.signal,track);
        return {streamed:true};
      }
      if (privileged) {
        controller.signal.throwIfAborted(); phase = 'privileged'; clearTimeout(timer);
        const budget = privileged === 'modelPricing' ? pricingDeadline : developerDeadline;
        timer = setTimeout(expire, budget);
        if (privileged === 'modelPricing') {
          const socket = request.socket, previous = socket.timeout ?? 0;
          socket.setTimeout(budget + 1000);
          const restore = () => { response.off('finish', restore); response.off('close', restore); if (!socket.destroyed) socket.setTimeout(previous); };
          response.once('finish', restore); response.once('close', restore);
        }
        return { result: await privilegedRoute(request, privileged, user, controller.signal) };
      }
      if (support) {
        controller.signal.throwIfAborted(); phase = 'support'; clearTimeout(timer);
        const budget = supportDeadlines[support]; timer = setTimeout(expire, budget);
        const socket = request.socket, previousTimeout = socket.timeout ?? 0;
        socket.setTimeout(budget + 1000);
        const restore = () => { response.off('finish', restore); response.off('close', restore); if (!socket.destroyed) socket.setTimeout(previousTimeout); };
        response.once('finish', restore); response.once('close', restore);
        return { result: await supportingRoute(request, support, user.authUser.id, controller.signal) };
      }
      if (resource) {
        controller.signal.throwIfAborted(); phase = 'resource'; clearTimeout(timer); timer = setTimeout(expire, resourceDeadline);
        return { result: await resourceRoute(request, resource, user.authUser.id, controller.signal) };
      }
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
      const schedule = afterResponseScheduler(response, track, diagnostic, controller.signal);
      if(streaming)writer=primaryStream(response,controller.signal,isReview?'review':'impression',track,()=>controller.abort('client_disconnect'));
      const result = isLearn
        ? await learn(request, user, controller.signal, schedule, diagnostic, learnGenerationDeadline)
        : await (isReview ? review : impression)(request, user.authUser.id, controller.signal, schedule, diagnostic, writer?.hooks);
      if(writer?.started){await writer.complete(result);return {streamed:true};}
      return { result };
    })());
    // Keep the controller registered for the complete pipeline, not just authentication.
    void pipeline.then(() => controllers.delete(controller), () => controllers.delete(controller));
    const operation = (async () => {
      try {
        const result = await Promise.race([pipeline, ended]);
        if (result === 'disconnected') return;
        if(result==='deadline'&&(isBecqi||primary)&&response.headersSent)return;
        if (result === 'deadline') return reject(response, phase === 'authentication' ? 503 : 504, phase === 'authentication' ? 'authentication_timeout' : phase === 'becqi' ? 'becqi_timeout' : phase === 'privileged' ? 'privileged_timeout' : phase === 'support' ? supportTimeout : phase === 'resource' ? 'resource_timeout' : phase === 'learn' ? 'learn_timeout' : phase === 'review' ? 'review_timeout' : 'impression_timeout');
        if('streamed' in result)return;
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
        if(writer?.started)await writer.fail();else authenticationError(response, error, diagnostic);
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
