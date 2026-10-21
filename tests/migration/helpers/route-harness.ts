/** Current-handler integration harness, NOT a Next server or future Azure server.
 * Only Next cookie access, after(), provider I/O, and Supabase wire I/O are doubled.
 * Real route validation, authorization, services, schemas and ledgers execute.
 * Each node:test file has its own process; tests in a file must remain sequential.
 */
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { User } from '@supabase/supabase-js';
import type { ReviewModelOutput } from '../../../lib/ai/schemas/review';

export const requireLocal = createRequire(resolve('package.json'));
export type Row = Record<string, any>;
export const USER_A = '00000000-0000-4000-8000-000000000001';
export const USER_B = '00000000-0000-4000-8000-000000000002';
export const EXPOSURE = '00000000-0000-4000-8000-000000000003';
export const REPORT = 'SYNTHETIC_MIGRATION_CASE. FINDINGS: A renal lesion is described. IMPRESSION: Renal lesion.';
export const REVIEW: ReviewModelOutput = {
  secondLook: [],
  edits: [{ section: 'Kidneys', category: 'terminology_error', severity: 'medium', confidence: 'high', originalText: 'renal lesion', replacementText: 'renal mass', why: 'Synthetic deterministic correction.' }],
  impression: ['Renal lesion.'], learnTopics: [{ topicKey: 'renal_mass', title: 'Renal mass' }],
};
export function deferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  const promise = new Promise<T>(r => { resolve = r; });
  return { promise, resolve };
}

export class RouteHarness {
  tables: Record<string, Row[]> = {
    allowed_users: [USER_A, USER_B].map((id, index) => ({ id, email: `member${index}@example.invalid`, first_name: 'Synthetic', last_name: 'Member', is_active: true, can_manage_second_look_catalog: false, can_manage_radiopaedia: false })),
    profiles: [], user_preferences: [], member_api_requests: [], member_model_usage: [],
    model_pricing: [{ id: 'synthetic-price', model: 'synthetic-review', input_usd_per_million: 2, cached_input_usd_per_million: 1, output_usd_per_million: 10 }],
    knowledge_topics: [], radiographics_articles: [], radiopaedia_topic_mappings: [],
    saved_topics: [], saved_articles: [], member_interactions: [], second_look_exposures: [],
  };
  identity: User | null = { id: USER_A, email: 'member0@example.invalid' } as User;
  authError = false;
  failures = new Set<string>();
  calls: { table: string; method: string; query: string; body?: any }[] = [];
  providerCalls: any[] = [];
  unexpectedRequests: string[] = [];
  streamOptions: any[] = [];
  streamProvider: (params: any, signal: AbortSignal) => Promise<AsyncIterable<any>> = async params => ({ async *[Symbol.asyncIterator]() { yield { type: 'response.output_text.delta', delta: 'Synthetic answer.' }; yield { type: 'response.completed', response: { id: randomUUID(), model: params.model, usage: { input_tokens: 10, output_tokens: 5 } } }; } });
  tasks: (() => Promise<void>)[] = [];
  provider: (params: any) => Promise<any> = async params => ({
    id: randomUUID(), model: params.model, usage: { input_tokens: 100, output_tokens: 20, input_tokens_details: { cached_tokens: 10 }, output_tokens_details: { reasoning_tokens: 5 } },
    output_parsed: params.text.format.name === 'radiology_review' ? structuredClone(REVIEW) : { impression: ['Renal lesion.'], reconciliationAlerts: [] },
  });
  persistenceStage: (stage: string, item?: Row) => Promise<void> = async () => {};
  private resolveReviewEvent(body: any) {
    const rows = this.tables.review_events;
    const existing = rows.find(row => row.user_id === body.p_user_id && row.operation_id === body.p_operation_id);
    if (existing) return existing.id;
    const row = { id: randomUUID(), user_id: body.p_user_id, operation_id: body.p_operation_id,
      request_id: rows.some(row => row.request_id === body.p_operation_id) ? randomUUID() : body.p_operation_id,
      canonical_study_type: body.p_canonical_study_type, modality: body.p_modality,
      body_region: body.p_body_region, context_tags: body.p_context_tags };
    rows.push(row); return row.id;
  }
  rpc: (name: string, body: any) => any = async (name, body) => {
    if (name === 'resolve_second_look_review_event') return this.resolveReviewEvent(body);
    if (name !== 'persist_second_look_review') throw new Error(`Unexpected in-memory RPC: ${name}`);
    // Test double only: stage gates/failures run before an indivisible JS commit.
    // Actual rollback/constraints are exercised separately by the real SQL suite.
    await this.persistenceStage('event');
    if (this.failures.has('second_look_exposures')) throw new Error('Synthetic exposure failure');
    await this.persistenceStage('exposures');
    for (const item of body.p_exposures) {
      if (this.failures.has('second_look_user_utility_state')) throw new Error('Synthetic utility failure');
      await this.persistenceStage('utility_insert', item); await this.persistenceStage('utility_update', item);
    }
    await this.persistenceStage('result');
    const event = this.resolveReviewEvent(body);
    for (const item of body.p_exposures) {
      const { utility_state, ...row } = item;
      const exposure = this.tables.second_look_exposures.find(e => e.review_event_id === event && e.second_look_concept_id === row.second_look_concept_id && e.context_scope === row.context_scope);
      if (!exposure) this.tables.second_look_exposures.push({ ...row, review_event_id: event, user_id: body.p_user_id });
      let state = this.tables.second_look_user_utility_state.find(e => e.user_id === body.p_user_id && e.second_look_concept_id === row.second_look_concept_id && e.context_scope === row.context_scope);
      if (!state) { state = { user_id: body.p_user_id, second_look_concept_id: row.second_look_concept_id, context_scope: row.context_scope, utility_state, first_seen_at: body.p_seen_at }; this.tables.second_look_user_utility_state.push(state); }
      Object.assign(state, { last_seen_at: body.p_seen_at, updated_at: body.p_seen_at });
    }
    return this.tables.second_look_exposures.filter(e => e.review_event_id === event && e.user_id === body.p_user_id).map(({ id, second_look_concept_id, context_scope }) => ({ id, second_look_concept_id, context_scope }));
  };
  private restore: (() => void)[] = [];

  install() {
    const vars: Record<string, string> = { SUPABASE_URL: 'https://migration-db.invalid', SUPABASE_SERVICE_ROLE_KEY: 'synthetic-offline-key', OPENAI_API_KEY: 'synthetic-offline-key', OPENAI_REVIEW_MODEL: 'synthetic-review', OPENAI_LEARN_MODEL: 'synthetic-learn', MOCK_AI: 'false' };
    for (const [key, value] of Object.entries(vars)) {
      const saved = process.env[key]; process.env[key] = value;
      this.restore.push(() => { if (saved === undefined) delete process.env[key]; else process.env[key] = saved; });
    }
    this.replaceModule('next/server', { ...requireLocal('next/server'), after: (task: () => Promise<void>) => this.tasks.push(task) });
    this.replaceModule('./lib/supabase/server.ts', { createClient: async () => ({ auth: { getUser: async () => ({ data: { user: this.identity }, error: this.authError ? new Error('Synthetic auth failure') : null }) } }) });
    const savedFetch = globalThis.fetch;
    globalThis.fetch = async (...args: Parameters<typeof fetch>) => {
      try { return await this.fetch(...args); }
      catch {
        this.unexpectedRequests.push('Unexpected or unsupported offline request');
        throw new Error('Unexpected or unsupported offline request');
      }
    };
    this.restore.push(() => { globalThis.fetch = savedFetch; });
    const { getOpenAIClient } = requireLocal('./lib/ai/client.ts');
    const client = getOpenAIClient();
    const original = client.responses.parse;
    client.responses.parse = async (params: any) => { this.providerCalls.push(params); return this.provider(params); };
    this.restore.push(() => { client.responses.parse = original; });
    const withOptions = client.withOptions;
    client.withOptions = (options: any) => {
      this.streamOptions.push(options);
      return { responses: { create: async (params: any, request: any) => { this.providerCalls.push(params); return this.streamProvider(params, request.signal); } } };
    };
    this.restore.push(() => { client.withOptions = withOptions; });
    return this;
  }
  private replaceModule(name: string, exports: any) {
    const id = requireLocal.resolve(name);
    const previous = requireLocal.cache[id];
    requireLocal.cache[id] = { id, filename: id, loaded: true, exports } as NodeJS.Module;
    this.restore.push(() => { if (previous) requireLocal.cache[id] = previous; else delete requireLocal.cache[id]; });
  }
  stubModule(name: string, exports: any) { this.replaceModule(name, exports); }
  route(name: string): Record<string, (request: Request) => Promise<Response>> {
    return requireLocal(`./app/api/${name}/route.ts`);
  }
  request(name: string, body?: unknown, method = 'POST', headers: HeadersInit = {}, signal?: AbortSignal) {
    return new Request(`https://frontend.invalid/api/${name}`, { method, headers: { 'Content-Type': 'application/json', ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal });
  }
  async call(name: string, body?: unknown, method = 'POST', headers?: HeadersInit) {
    const handler = this.route(name)[method];
    if (!handler) throw new Error('Method not exported; Next framework 405 behavior is not simulated.');
    return handler(this.request(name, body, method, headers));
  }
  async flush() {
    for (const task of this.tasks.splice(0)) await task();
    if (this.unexpectedRequests.length) throw new Error(`Harness rejected ${this.unexpectedRequests.length} unexpected request(s), including swallowed failures.`);
  }
  async close() { await this.flush(); for (const restore of this.restore.reverse()) restore(); }
  member(id = USER_A) { this.identity = { id, email: id === USER_A ? 'member0@example.invalid' : 'member1@example.invalid' } as User; }

  fetch: typeof fetch = async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (url.origin !== 'https://migration-db.invalid' || !url.pathname.startsWith('/rest/v1/')) throw new Error('Unexpected offline destination.');
    const table = url.pathname.slice('/rest/v1/'.length);
    const body = ['POST', 'PATCH'].includes(request.method) ? await request.json() : undefined;
    this.calls.push({ table, method: request.method, query: url.search, body });
    const json = (value: unknown, status = 200, extra: HeadersInit = {}) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json', ...extra } });
    // A terminal DB error exercises application fallback without SDK backoff timers.
    if (this.failures.has(table)) return json({ message: 'Synthetic database unavailable' }, 400);
    if (table.startsWith('rpc/')) {
      try { return json(await this.rpc(table.slice(4), body)); }
      catch (error) { return json({ message: 'Synthetic RPC rejected', code: (error as { code?: string })?.code ?? 'P0001' }, 400); }
    }
    const rows = this.tables[table];
    if (!rows) throw new Error(`Unconfigured in-memory table: ${table}`);
    const matches = (row: Row) => [...url.searchParams].every(([key, value]) => {
      if (['select', 'on_conflict', 'order', 'limit', 'offset', 'columns'].includes(key)) return true;
      if (key === 'or') {
        const clauses = [...value.matchAll(/(concept_key|id)\.in\.\(([^)]*)\)/g)];
        if (!clauses.length) throw new Error('Unsupported in-memory OR expression');
        return clauses.some(([, column, values]) => values.split(',').includes(String(row[column])));
      }
      if (value.startsWith('eq.')) return String(row[key]) === value.slice(3);
      if (value.startsWith('in.')) return value.slice(4, -1).split(',').map(v => v.replaceAll('"', '')).includes(String(row[key]));
      if (value === 'is.null') return row[key] == null;
      if (value.startsWith('lte.')) return row[key] == null || String(row[key]) <= value.slice(4);
      throw new Error(`Unsupported in-memory filter operator for ${key}`);
    });
    let selected = rows.filter(matches);
    const preference = request.headers.get('prefer') ?? '';
    if (request.method === 'POST') {
      selected = [];
      for (const item of Array.isArray(body) ? body : [body]) {
        const keys = (url.searchParams.get('on_conflict') ?? 'id').split(',');
        const existing = rows.find(row => keys.every(key => item[key] != null && row[key] === item[key]));
        if (existing) { if (!preference.includes('ignore-duplicates')) Object.assign(existing, item); selected.push(existing); }
        else { const created = { id: randomUUID(), ...item }; rows.push(created); selected.push(created); }
      }
    } else if (request.method === 'PATCH') selected.forEach(row => Object.assign(row, body));
    else if (request.method === 'DELETE') this.tables[table] = rows.filter(row => !matches(row));
    const count = selected.length;
    const limit = Number(url.searchParams.get('limit') ?? count);
    selected = selected.slice(0, limit);
    // Project columns so a mock cannot hide accidental application reads of unselected data.
    const fields = url.searchParams.get('select');
    if (fields && fields !== '*' && !fields.includes('(')) selected = selected.map(row => Object.fromEntries(fields.split(',').filter(key => key in row).map(key => [key, row[key]])));
    if (request.method === 'HEAD') return new Response(null, { headers: { 'Content-Range': `0-${Math.max(0, count - 1)}/${count}` } });
    if (request.headers.get('accept')?.includes('vnd.pgrst.object')) return selected.length === 1 ? json(selected[0]) : json({ message: 'No single row', code: 'PGRST116', details: `${selected.length} rows` }, 406);
    return json(selected);
  };
}
