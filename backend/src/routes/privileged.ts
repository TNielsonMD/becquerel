import { modelPricingSchema } from '../../../lib/member-analytics/model-pricing-contract';
import { saveModelPricing, ModelPricingError } from '../../../lib/member-analytics/model-pricing-service';
import type { IncomingMessage } from 'node:http';
import { requireBearerPermission, type BearerAuthorizedUser } from '../../../lib/auth/bearer-user';
import { createAdminClient } from '../../../lib/supabase/admin';
import { MutationSchema, isMappingMutation, mutateDatabase } from '../../../lib/developer-database/mutations';
import { articleQuery, topicQuery, mappingSchema, type PrivilegedOperation } from '../../../lib/developer-database/privileged-contracts';
import { loadClinicalDatabase, articleDetail, topicDetail } from '../../../lib/developer-database/clinical-data';
import * as corpus from '../../../lib/developer-database/corpus-operations';
import { loadMemberAnalytics } from '../../../lib/member-analytics/data';
import { readConsole } from '../../../lib/developer-console/service';
import { consoleQuery, memberAnalyticsQuery } from '../../../lib/developer-console/contracts';
import { ZodError } from 'zod';
import { normalizeRadiopaediaUrl } from '../../../lib/radiopaedia/normalize';
import { BodyError, readClinicalJson } from '../clinical/body';
const headers = { 'Cache-Control': 'no-store' };
const failure = 'Changes could not be saved. Refresh and check for an existing alias or a changed record before retrying.';
/** Only the dispatcher supplies this verified, request-local actor. */
export async function privilegedRoute(request: IncomingMessage, operation: PrivilegedOperation, user: BearerAuthorizedUser, signal: AbortSignal): Promise<Response> {
  signal.throwIfAborted();
  requireBearerPermission(user, operation === 'mapping' ? 'canManageRadiopaedia' : 'canManageSecondLookCatalog');
  try {
    if (request.method === 'GET') {
      const search = new URL(request.url!, 'http://backend.invalid').searchParams;
      if ([...search.keys()].length !== new Set(search.keys()).size) throw new BodyError(400, 'invalid_query');
      const query = Object.fromEntries(search);
      if (operation === 'memberAnalytics') {
        const { memberId } = memberAnalyticsQuery.parse(query);
        const data = await loadMemberAnalytics(signal);
        if (memberId && !data.members.some(member => member.id === memberId)) {
          // A failed membership source cannot establish nonexistence.
          return Response.json({ error: data.warnings.some(w => w.startsWith('allowed_users')) ? 'Analytics unavailable.' : 'Member not found.' }, { status: data.warnings.some(w => w.startsWith('allowed_users')) ? 503 : 404, headers });
        }
        const payload = { data, memberId: memberId ?? null };
        if (Buffer.byteLength(JSON.stringify(payload)) > 32 * 1024 * 1024) throw new Error("Analytics response requires capacity review.");
        return Response.json(payload, { headers });
      }
      if (operation === 'console') {
        const { kind, ...filters } = consoleQuery.parse(query);
        const result = await readConsole(filters, kind, signal);
        if (Buffer.byteLength(JSON.stringify(result)) > 32 * 1024 * 1024) throw new Error("Console response requires capacity review.");
        return Response.json(result, { status: result.data ? 200 : 503, headers });
      }
      if (operation === 'article') return Response.json({ article: await articleDetail(articleQuery.parse(query).id, signal) }, { headers });
      if (operation === 'topic') return Response.json({ topic: await topicDetail(topicQuery.parse(query).key, signal) }, { headers });
      if (Object.keys(query).length) throw new BodyError(400, 'unexpected_query');
      if (operation === 'corpus') return await corpus.GET(user, signal);
      return Response.json({ catalog: await loadClinicalDatabase(signal), canEditMappings: user.permissions.canManageRadiopaedia }, { headers });
    }
    if ((request.url ?? '').includes('?')) throw new BodyError(400, 'unexpected_query');
    const body = await readClinicalJson(request, signal, 32 * 1024);
    signal.throwIfAborted();
    if (operation === 'modelPricing') {
      const parsed = modelPricingSchema.safeParse(body);
      if (!parsed.success) return Response.json({ error: { code: 'pricing_validation', message: 'Check the model, UTC date and nonnegative prices.' } }, { status: 400, headers });
      return Response.json(await saveModelPricing(createAdminClient(signal), parsed.data, signal), { headers });
    }
    if (operation === 'database') {
      const parsed = MutationSchema.safeParse(body);
      if (!parsed.success) return Response.json({ error: 'Check the form and required confirmation.' }, { status: 400, headers });
      if (isMappingMutation(parsed.data)) requireBearerPermission(user, 'canManageRadiopaedia');
      await mutateDatabase(createAdminClient(signal), parsed.data, user.authUser.id);
      signal.throwIfAborted(); return Response.json({ ok: true }, { headers });
    }
    if (operation === 'corpus') {
      const web = new Request('http://backend.invalid/api/developer/second-look', { method: request.method, body: JSON.stringify(body) });
      if (request.method === 'POST') return await corpus.POST(web, user, signal);
      if (request.method === 'DELETE') return await corpus.DELETE(web, user, signal);
      return await corpus.PATCH(web, user, signal);
    }
    const input = mappingSchema.parse(body), now = new Date().toISOString();
    const changes = input.action === 'verify'
      ? { status: 'verified', verified_at: now, verified_by: user.authUser.id, rejected_at: null, rejected_by: null, updated_at: now }
      : input.action === 'reject'
        ? { status: 'rejected', rejected_at: now, rejected_by: user.authUser.id, verified_at: null, verified_by: null, updated_at: now }
        : (() => { const corrected = normalizeRadiopaediaUrl(input.url); return { radiopaedia_slug: corrected.slug, radiopaedia_url: corrected.url, status: 'candidate', source: 'human_corrected', verified_at: null, verified_by: null, rejected_at: null, rejected_by: null, updated_at: now }; })();
    signal.throwIfAborted();
    const { data, error } = await createAdminClient(signal).from('radiopaedia_topic_mappings').update(changes).eq('id', input.mappingId).select('id,radiopaedia_url,status').single();
    signal.throwIfAborted();
    if (error || !data) throw new Error();
    return Response.json({ mapping: data }, { headers });
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof Error && error.name === 'BearerAuthorizationError') throw error;
    if (operation === 'modelPricing' && !(error instanceof BodyError)) {
      const duplicate = error instanceof ModelPricingError && error.code === 'pricing_duplicate';
      return Response.json({ error: { code: duplicate ? 'pricing_duplicate' : 'pricing_uncertain', message: duplicate ? 'Price could not be saved. This model and effective date may already exist.' : 'Pricing may have partially completed. Check saved pricing history and refresh analytics before another explicit action.' } }, { status: duplicate ? 400 : 503, headers });
    }
    if (operation === 'memberAnalytics' || operation === 'console') return Response.json({ error: 'Analytics data is temporarily unavailable.' }, { status: error instanceof ZodError || error instanceof BodyError ? 400 : 503, headers });
    if (error instanceof BodyError) return Response.json({ error: { code: error.code, message: 'Request unavailable.' } }, { status: error.status, headers });
    return Response.json({ error: operation === 'database' ? failure : operation === 'mapping' ? 'Mapping could not be updated.' : 'Catalog data is temporarily unavailable.' }, { status: 400, headers });
  }
}
