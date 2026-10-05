import type { AnalyticsData, ApiRequest, Member } from './types';
export const DAY = 86400000;
export const TIMEZONE = 'America/Chicago';
export const dayKey = (date: string | Date) => new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(date));
export function requestsFor(data: AnalyticsData, userId: string | null) { return userId ? data.requests.filter(r => r.user_id === userId) : []; }
export function reviewsFor(requests: ApiRequest[]) { return requests.filter(r => r.outcome === 'success' && (r.feature === 'review' || r.feature === 'impression') && !r.is_mock); }
export function lastActivity(data: AnalyticsData, member: Member) {
  return [...requestsFor(data, member.userId).map(r => r.started_at), ...data.interactions.filter(r => r.user_id === member.userId).map(r => r.created_at), ...data.feedback.filter(r => r.user_id === member.userId).map(r => r.created_at), ...data.exposures.filter(r => r.user_id === member.userId).map(r => r.shown_at), ...data.topics.filter(r => r.user_id === member.userId).map(r => r.saved_at), ...data.articles.filter(r => r.user_id === member.userId).map(r => r.created_at)].sort().at(-1) ?? null;
}
export function costFor(data: AnalyticsData, requests: ApiRequest[]) {
  const ids = new Set(requests.map(r => r.id));
  const usage = data.usage.filter(u => ids.has(u.request_id));
  const uncovered = requests.reduce((n,r) => n + (r.is_mock ? 0 : r.outcome === 'pending' ? 1 : Math.max(0, r.model_calls - usage.filter(u => u.request_id === r.id).length) + r.sdk_retries), 0);
  const unknown = usage.filter(u => u.estimated_cost_usd == null).length + uncovered;
  return { known: usage.reduce((n,u) => n + Number(u.estimated_cost_usd ?? 0),0), unknown, usage };
}
export function interactionStats(data: AnalyticsData, userId: string | null) {
  const exposures = data.exposures.filter(e => e.user_id === userId);
  const feedback = data.feedback.filter(f => f.user_id === userId);
  const actions = data.interactions.filter(i => i.user_id === userId && i.exposure_id);
  const touched = new Set([...feedback.map(f => f.exposure_id), ...actions.map(i => i.exposure_id)]);
  const latest = new Map<string, typeof feedback[number]>();
  for (const f of [...feedback].sort((a,b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id))) if (['useful','not_useful'].includes(f.feedback_type)) latest.set(f.exposure_id,f);
  const rated = [...latest.values()];
  return { exposures, feedback, touched: exposures.filter(e => touched.has(e.id)).length, useful: rated.filter(f => f.feedback_type==='useful').length, negative: rated.filter(f => f.feedback_type==='not_useful').length, rated: rated.length, rate: exposures.length ? exposures.filter(e => touched.has(e.id)).length / exposures.length : null };
}
export function engagement(reviews: ApiRequest[], now: string) {
  const recent = reviews.filter(r => Date.parse(r.started_at) >= Date.parse(now)-30*DAY).length;
  const last = [...reviews].sort((a,b) => a.started_at.localeCompare(b.started_at)).at(-1);
  const idle = last ? Math.floor((Date.parse(dayKey(now)+'T12:00:00Z')-Date.parse(dayKey(last.started_at)+'T12:00:00Z'))/DAY) : null;
  const days = new Set(reviews.map(r => dayKey(r.started_at)));
  let streak = 0;
  let cursor = Date.parse(dayKey(now)+'T12:00:00Z');
  if (!days.has(dayKey(now))) cursor -= DAY;
  while (days.has(new Date(cursor).toISOString().slice(0,10))) { streak++; cursor -= DAY; }
  return { recent, idle, streak, activeDays: days.size, label: idle == null ? 'No recorded reviews' : idle >= 30 ? 'Inactive' : idle >= 14 ? 'At risk' : recent >= 100 ? 'Power user' : recent >= 10 ? 'Active' : 'Occasional' };
}
export function percentile(value: number, cohort: number[]) { return cohort.length ? Math.round(100 * cohort.filter(v => v < value).length / cohort.length) : null; }
export function periodStart(now: string, period: string) {
  const date = new Date(dayKey(now)+'T12:00:00Z');
  if (period==='Today') return dayKey(now);
  if (period==='This week') { date.setUTCDate(date.getUTCDate()-((date.getUTCDay()+6)%7)); return date.toISOString().slice(0,10); }
  if (period==='This month') return dayKey(now).slice(0,7)+'-01';
  if (period==='Lifetime') return '0000-01-01';
  if (period==='Last 6 months' || period==='Last 12 months') { const originalDay=date.getUTCDate(); date.setUTCDate(1); date.setUTCMonth(date.getUTCMonth()-(period==='Last 6 months'?6:12)); date.setUTCDate(Math.min(originalDay,new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate())); return date.toISOString().slice(0,10); }
  date.setUTCDate(date.getUTCDate()-(period==='Last 90 days'?89:period==='Last 7 days'?6:29)); return date.toISOString().slice(0,10);
}

// Shared product-activity definition. Passive views, settings, exposures and mode selections do not qualify.
export function qualifyingActivity(data:AnalyticsData,userId:string|null) {
 if(!userId)return [] as string[];
 return [...requestsFor(data,userId).filter(r=>r.outcome==='success'&&!r.is_mock).map(r=>r.started_at),
  ...data.interactions.filter(i=>i.user_id===userId&&['learn_open','second_look_rating_edit'].includes(i.action)).map(i=>i.created_at),
  ...data.feedback.filter(f=>f.user_id===userId).map(f=>f.created_at)];
}
