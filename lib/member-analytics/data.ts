import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import type { AnalyticsData, Member } from './types';

export async function loadMemberAnalytics(signal?: AbortSignal): Promise<AnalyticsData> {
  signal?.throwIfAborted();
  const db = createAdminClient(signal);
  const warnings: string[] = [];
  async function rows(table: string, fields: string, order = 'id'): Promise<Record<string, unknown>[]> {
    const result: Record<string, unknown>[] = [];
    for (let offset = 0;; offset += 500) {
      signal?.throwIfAborted();
      const { data, error } = await db.from(table).select(fields).order(order).range(offset, offset + 499);
      signal?.throwIfAborted();
      if (error) { warnings.push(`${table} data unavailable. Metrics using this source are incomplete.`); return []; }
      result.push(...data as unknown as Record<string, unknown>[]);
      if (result.length > 100_000) throw new Error("Analytics source exceeds the safe capacity limit.");
      if (data.length < 500) return result;
      if (result.length === 100_000) throw new Error("Analytics source requires capacity review; no partial metrics returned.");
    }
  }
  const [allowed, profiles, preferences, requests, usage, interactions, exposures, feedback, topics, articles, concepts, config] = await allObserved([
    rows('allowed_users','id,email,first_name,last_name,is_active,can_manage_second_look_catalog,created_at'),
    rows('profiles','user_id,email,display_name,first_signed_in_at','user_id'),
    rows('user_preferences','user_id,theme,review_mode,second_look_enabled,major_edits_only,learn_enabled,font_family,font_size'),
    rows('member_api_requests','id,user_id,feature,started_at,finished_at,outcome,duration_ms,is_mock,sdk_retries,model_calls,has_case_context,conversation_turn_number,conversation_session_id,web_search_used'),
    rows('member_model_usage','id,request_id,model,input_tokens,cached_input_tokens,output_tokens,reasoning_tokens,estimated_cost_usd'),
    rows('member_interactions','id,user_id,action,topic_key,exposure_id,created_at'),
    rows('second_look_exposures','id,user_id,review_event_id,second_look_concept_id,canonical_study_type,modality,body_region,context_tags,shown_at'),
    rows('second_look_feedback_events','id,user_id,exposure_id,second_look_concept_id,feedback_type,created_at'),
    rows('saved_topics','id,user_id,topic_key,title,saved_at'), rows('saved_articles','id,user_id,created_at'),
    rows('second_look_concepts','id,display_name'), rows('member_analytics_config','id,tracking_started_at'),
  ]);
  const accounts = new Map<string, { id: string; created_at: string; last_sign_in_at?: string }>();
  for (let page = 1;; page++) {
    signal?.throwIfAborted();
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 500 });
    signal?.throwIfAborted();
    if (error) { warnings.push('Sign-in information unavailable.'); break; }
    for (const user of data.users) if (user.email) accounts.set(user.email.toLowerCase(), user);
    if (data.users.length < 500) break;
    if (page >= 200) throw new Error("Account source requires capacity review.");
  }
  const members: Member[] = allowed.map(row => {
    const account = accounts.get(String(row.email).toLowerCase());
    const profile = profiles.find(p => p.user_id === account?.id);
    const pref = preferences.find(p => p.user_id === account?.id);
    return { id: String(row.id), email: String(row.email), firstName: String(row.first_name), lastName: String(row.last_name), displayName: String(profile?.display_name ?? `${row.first_name} ${row.last_name}`), isActive: Boolean(row.is_active), isDeveloper: Boolean(row.can_manage_second_look_catalog), createdAt: String(row.created_at), userId: account?.id ?? null, accountCreatedAt: account?.created_at ?? null, lastSignIn: account?.last_sign_in_at ?? null, firstSignIn: profile?.first_signed_in_at ? String(profile.first_signed_in_at) : null, preferences: pref as Member['preferences'] ?? null };
  });
  return { members, requests, usage, interactions, exposures, feedback, topics, articles, concepts, trackingSince: config[0]?.tracking_started_at ?? null, warnings, now: new Date().toISOString() } as AnalyticsData;
}

// Observe every sibling before releasing request work, including noncooperative transports.
async function allObserved<T>(work: Promise<T>[]): Promise<T[]> {
 const results = await Promise.allSettled(work);
 const failed = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
 if (failed) throw failed.reason;
 return results.map(r => (r as PromiseFulfilledResult<T>).value);
}
