// Deliberate test composition OUTSIDE backend/dist. Production startup has no
// synthetic-auth flag, fixture loader, token fallback, or test-module import.
const { createBackend } = require(process.argv[2]);
const user = { id: 'synthetic-compiled-user', email: 'sensitive@example.invalid', user_metadata: { role: 'administrator' } };
// Only test composition supplies synthetic configuration and wire responses.
process.env.SUPABASE_URL = 'https://compiled-db.invalid';
process.env.NEXT_PUBLIC_SUPABASE_URL = process.env.SUPABASE_URL;
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'synthetic-public';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'synthetic-compiled-key';
process.env.OPENAI_API_KEY = 'synthetic-compiled-key';
process.env.MOCK_AI = 'false';
process.env.OPENAI_REVIEW_MODEL = 'synthetic-compiled-review';
const authMode = process.argv[3] === 'auth-lifecycle';
const userB = { ...user, id: 'synthetic-compiled-other', email: 'other@example.invalid' };
let authCalls=0, dbCalls=0, authWrites=0;
const cancelMode = process.argv[3] === 'cancel-provider';
const tables = Object.fromEntries(['second_look_concepts', 'second_look_concept_aliases', 'second_look_taxonomy_values', 'second_look_taxonomy_aliases', 'second_look_concept_applicability', 'second_look_user_utility_state', 'second_look_global_utility', 'review_events', 'second_look_exposures', 'member_api_requests', 'member_model_usage', 'model_pricing'].map(name => [name, []]));
tables.second_look_taxonomy_values = ['modality', 'body_region'].map(dimension => ({ id: crypto.randomUUID(), dimension, key: 'other', status: 'active', display_name: 'Other' }));
tables.allowed_users = [{ email: user.email, first_name: 'Synthetic', last_name: 'Member', is_active: true, can_manage_second_look_catalog: true, can_manage_radiopaedia: false }];
if(authMode) tables.allowed_users.push({ ...tables.allowed_users[0], email: userB.email, can_manage_second_look_catalog: false });
tables.profiles=[]; tables.user_preferences=[];
let modelCalls = 0, ledgerFinal = 0, usageRows = 0;
globalThis.fetch = async (input, init) => {
  const req = new Request(input, init); const url = new URL(req.url);
  if (url.origin === 'https://compiled-db.invalid' && url.pathname === '/auth/v1/user') {
    authCalls++;
    if(authMode && req.headers.get('authorization') === 'Bearer pending') return new Promise((_, reject) => {
      const abort=()=>{req.signal.removeEventListener('abort',abort);process.send({event:'auth_cancelled'});reject(new DOMException('Synthetic cancellation','AbortError'));};
      req.signal.addEventListener('abort',abort,{once:true});process.send({event:'auth_pending'});if(req.signal.aborted)abort();
    });
    if(authMode && req.headers.get('authorization') === 'Bearer other') return Response.json(userB);
    return req.headers.get('authorization') === 'Bearer synthetic-compiled-token' ? Response.json(user) : Response.json({msg:'Invalid synthetic token', code:'bad_jwt'}, {status:401});
  }
  if (url.origin === 'https://api.openai.com' && url.pathname === '/v1/responses') {
    modelCalls++;
    if (cancelMode) return new Promise((_, reject) => {
      const abort = () => { req.signal.removeEventListener('abort', abort); process.send({ event: 'provider_cancelled' }); reject(new DOMException('Synthetic abort.', 'AbortError')); };
      req.signal.addEventListener('abort', abort, { once: true }); process.send({ event: 'provider_pending' });
      if (req.signal.aborted) abort();
    });
    const body = await req.json();
    if (body.store !== false || !['radiology_impression_only', 'radiology_review'].includes(body.text.format.name)) throw new Error('Compiled provider contract mismatch.');
    const output = body.text.format.name === 'radiology_review' ? { secondLook: [{ feedbackKey: 'renal_mass__venous_extension', findingKey: 'renal_mass', associationKey: 'venous_extension', title: 'Synthetic compiled check.', reason: 'Synthetic consideration.', priority: 'high', confidence: 'needs_image_confirmation' }], edits: [], impression: ['Synthetic compiled review.'], learnTopics: [{ topicKey: 'renal_mass', title: 'Renal Mass' }] } : { impression: ['Synthetic compiled impression.'], reconciliationAlerts: [] };
    return Response.json({ id: 'compiled-response' , object: 'response', status: 'completed', model: body.model,
      output: [{ type: 'message', id: 'compiled-message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: JSON.stringify(output), annotations: [] }] }],
      usage: { input_tokens: 100, output_tokens: 20, input_tokens_details: { cached_tokens: 10 }, output_tokens_details: { reasoning_tokens: 5 } } });
  }
  if (url.origin === 'https://compiled-db.invalid' && url.pathname.startsWith('/rest/v1/')) {
    dbCalls++; if(req.method !== 'GET')authWrites++;
    const body = ['POST', 'PATCH'].includes(req.method) ? await req.json() : undefined;
    if (url.pathname.endsWith('/member_api_requests') && req.method === 'PATCH') {
      if (body.user_id !== user.id || body.outcome !== (cancelMode ? 'failed' : 'success') || body.model_calls !== 1) throw new Error('Compiled ledger mismatch.');
      ledgerFinal++;
    }
    if (url.pathname.endsWith('/member_model_usage')) {
      if (body.length !== 1 || body[0].input_tokens !== 100 || body[0].output_tokens !== 20) throw new Error('Compiled usage mismatch.');
      usageRows += body.length;
    }
    if (url.pathname === '/rest/v1/rpc/persist_second_look_review') {
      const rows = tables.review_events;
      let row = rows.find(row => row.user_id === body.p_user_id && row.operation_id === body.p_operation_id);
      if (!row) {
        row = { id: crypto.randomUUID(), user_id: body.p_user_id, operation_id: body.p_operation_id,
          request_id: rows.some(row => row.request_id === body.p_operation_id) ? crypto.randomUUID() : body.p_operation_id,
          canonical_study_type: body.p_canonical_study_type, modality: body.p_modality, body_region: body.p_body_region, context_tags: body.p_context_tags };
        rows.push(row);
      }
      for (const item of body.p_exposures) {
        const { utility_state, ...entry } = item;
        if (!tables.second_look_exposures.some(e => e.review_event_id === row.id && e.second_look_concept_id === entry.second_look_concept_id && e.context_scope === entry.context_scope)) tables.second_look_exposures.push({ ...entry, review_event_id: row.id, user_id: body.p_user_id });
        let state = tables.second_look_user_utility_state.find(s => s.user_id === body.p_user_id && s.second_look_concept_id === entry.second_look_concept_id && s.context_scope === entry.context_scope);
        if (!state) { state = { user_id: body.p_user_id, second_look_concept_id: entry.second_look_concept_id, context_scope: entry.context_scope, utility_state, first_seen_at: body.p_seen_at }; tables.second_look_user_utility_state.push(state); }
        Object.assign(state, { last_seen_at: body.p_seen_at, updated_at: body.p_seen_at });
      }
      return Response.json(tables.second_look_exposures.filter(e => e.review_event_id === row.id).map(({ id, second_look_concept_id, context_scope }) => ({ id, second_look_concept_id, context_scope })));
    }
    const table = tables[url.pathname.slice('/rest/v1/'.length)];
    if (!table) throw new Error('Unconfigured compiled table.');
    const matches = row => [...url.searchParams].every(([key, value]) => {
      if (['select', 'on_conflict', 'order', 'limit', 'columns'].includes(key)) return true;
      if (key === 'or') return [...value.matchAll(/(concept_key|id)\.in\.\(([^)]*)\)/g)].some(([, column, list]) => list.split(',').includes(String(row[column])));
      if (value.startsWith('eq.')) return String(row[key]) === value.slice(3);
      if (value.startsWith('in.')) return value.slice(4,-1).split(',').includes(String(row[key]));
      if (value.startsWith('lte.')) return true;
      throw new Error('Unsupported compiled filter.');
    });
    let selected = table.filter(matches);
    if (req.method === 'POST') {
      selected = [];
      for (const row of Array.isArray(body) ? body : [body]) {
        const keys = (url.searchParams.get('on_conflict') || 'id').split(',');
        const existing = table.find(item => keys.every(key => row[key] != null && row[key] === item[key]));
        if (existing) { if (!(req.headers.get('prefer') || '').includes('ignore-duplicates')) Object.assign(existing, row); selected.push(existing); }
        else { const created = { id: crypto.randomUUID(), ...row }; table.push(created); selected.push(created); }
      }
    } else if (req.method === 'PATCH') selected.forEach(row => Object.assign(row, body));
    if (req.headers.get('accept')?.includes('vnd.pgrst.object')) return selected.length === 1 ? Response.json(selected[0]) : Response.json({ code: 'PGRST116', details: '0 rows' }, { status: 406 });
    return Response.json(selected);
  }
  throw new Error('Unexpected compiled fixture destination.');
};
const backend = createBackend({
  ...(authMode ? { authenticationDeadlineMs: 150, shutdownGraceMs: 2000 } : {}),
  diagnostic: event => console.info(JSON.stringify(event)),

});
process.on('message', message => {
  if(message?.command==='update')Object.assign(tables.allowed_users[0],message.values);
  if(message?.command==='reset') { authCalls=0;dbCalls=0;authWrites=0; }
  process.send({event:'command',id:message.id,authCalls,dbCalls,authWrites});
});
let closing = false;
const shutdown = () => {
  if (closing) return;
  closing = true;
  backend.shutdown().then(({ forced }) => process.exit(authMode ? (forced || modelCalls !== 0 || backend.application.pendingWork() !== 0 ? 1 : 0) : forced || modelCalls !== (cancelMode ? 1 : 2) || ledgerFinal !== (cancelMode ? 1 : 2) || usageRows !== (cancelMode ? 0 : 2) || (!cancelMode && (tables.review_events.length !== 1 || tables.second_look_exposures.length !== 1 || tables.second_look_user_utility_state.length !== 1)) ? 1 : 0), () => process.exit(1));
};
process.on('SIGTERM', shutdown); process.on('SIGINT', shutdown);
backend.listen().then(({ port }) => process.send({ event: 'ready', port }), () => process.exit(1));
