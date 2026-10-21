import type { IncomingMessage } from 'node:http';
import { createAdminClient } from '../../../lib/supabase/admin';
import { getCanonicalTopics } from '../../../lib/learn/topicRepository';
import { searchRadiographicsReading } from '../../../lib/learn/suggestedReading';
import { feedbackSchema, interactionSchema, searchSchema, type SupportingOperation } from '../../../lib/supporting/contracts';
import { BodyError, readClinicalJson } from '../clinical/body';
const headers = { 'Cache-Control': 'no-store, max-age=0' };
const feedbackFailure = { ok: false, error: 'Feedback was not recorded.' };
/** Identity is supplied only by the bearer-authorized dispatcher, never JSON. */
export async function supportingRoute(request: IncomingMessage, operation: SupportingOperation, userId: string, signal: AbortSignal): Promise<Response> {
  const check = () => signal.throwIfAborted();
  try {
    check();
    const raw = await readClinicalJson(request, signal, operation === 'search' ? 2 * 1024 : 4 * 1024);
    check();
    if (operation === 'search') {
      const { query } = searchSchema.parse(raw);
      const results = await searchRadiographicsReading(query, 6, signal);
      check(); return Response.json({ results }, { headers });
    }
    if (operation === 'feedback') {
      const input = feedbackSchema.parse(raw);
      // Legacy's synthetic persisted:false acknowledgement must not acknowledge
      // production feedback when the required persistence dependency is missing.
      if (!(process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL) || !process.env.SUPABASE_SERVICE_ROLE_KEY) return Response.json(feedbackFailure, { status: 503, headers });
      const { error } = await createAdminClient(signal).rpc('record_second_look_feedback', { p_user_id: userId, p_exposure_id: input.exposureId, p_client_event_id: input.clientEventId, p_feedback_type: input.feedback });
      check(); if (error) throw new Error();
      return Response.json({ ok: true, persisted: true }, { headers });
    }
    const input = interactionSchema.parse(raw), db = createAdminClient(signal);
    if (input.exposureId) {
      const { data, error } = await db.from('second_look_exposures').select('id').eq('id', input.exposureId).eq('user_id', userId).maybeSingle();
      check(); if (error || !data) return Response.json({ error: 'Invalid suggestion.' }, { status: 400, headers });
    }
    if (input.topicKey) {
      const topics = await getCanonicalTopics([input.topicKey], signal);
      check(); if (input.action !== 'learn_open' || !topics.found.has(input.topicKey)) return Response.json({ error: 'Invalid topic.' }, { status: 400, headers });
    }
    check();
    const { error } = await db.from('member_interactions').upsert({ id: input.id, user_id: userId, action: input.action, exposure_id: input.exposureId ?? null, topic_key: input.topicKey ?? null }, { onConflict: 'id', ignoreDuplicates: true });
    check(); if (error) throw new Error();
    return Response.json({ ok: true }, { headers });
  } catch (error) {
    check();
    if (error instanceof BodyError) return Response.json({ error: { code: error.code, message: 'Request unavailable.' } }, { status: error.status, headers });
    return Response.json(operation === 'feedback' ? feedbackFailure : operation === 'search' ? { results: [] } : { ok: false }, { status: 400, headers });
  }
}
