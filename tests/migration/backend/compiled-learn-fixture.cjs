// Test-only external composition: actual compiled backend, SDK and JSON parsing.
const { createBackend } = require(process.argv[2]);
const mode = process.argv[3] || 'normal';
Object.assign(process.env, { SUPABASE_URL: 'https://compiled-learn.invalid', NEXT_PUBLIC_SUPABASE_URL: 'https://compiled-learn.invalid', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'synthetic-public', SUPABASE_SERVICE_ROLE_KEY: 'synthetic-service-key', OPENAI_API_KEY: 'synthetic-model-key', OPENAI_LEARN_MODEL: 'synthetic-learn', MOCK_AI: 'false' });
const users = ['a', 'b'].map((_, i) => ({ id: `00000000-0000-4000-8000-00000000000${i + 1}`, email: `synthetic${i}@example.invalid` }));
const tables = { allowed_users: users.map(user => ({ email: user.email, first_name: 'Synthetic', last_name: 'Member', is_active: true, can_manage_second_look_catalog: false, can_manage_radiopaedia: false })), saved_topics: [], saved_articles: [], profiles: [], user_preferences: [], knowledge_topics: [], radiographics_articles: [], radiopaedia_topic_mappings: [], member_api_requests: [], member_model_usage: [], model_pricing: [] };
let modelCalls = 0, unexpectedRequests = 0;
const held = new Map();
const send = value => { if (process.connected) process.send(value); };
const topic = key => ({ topicKey: key, title: 'Synthetic compiled topic', associations: [], imagingPearls: [], mimics: [], managementImplications: [], boardPearl: null });
globalThis.fetch = async (input, init) => {
  const req = new Request(input, init), url = new URL(req.url);
  if (url.origin === 'https://compiled-learn.invalid' && url.pathname === '/auth/v1/user') {
    const index = ['Bearer a', 'Bearer b'].indexOf(req.headers.get('authorization'));
    return index < 0 ? Response.json({ msg: 'Invalid token', code: 'bad_jwt' }, { status: 401 }) : Response.json(users[index]);
  }
  if (url.origin === 'https://api.openai.com' && url.pathname === '/v1/responses') {
    modelCalls++; const body = await req.json();
    if (body.store !== false || body.reasoning.effort !== 'low' || body.text.format.name !== 'canonical_radiology_learning_topics') throw new Error('Compiled Learn contract mismatch');
    const descriptor = JSON.parse(body.input[1].content.split('\n').slice(1).join('\n'))[0];
    if (descriptor.topicKey.startsWith('held_')) {
      await new Promise(resolve => { held.set(descriptor.topicKey, resolve); send({ event: 'model_pending', topicKey: descriptor.topicKey }); });
    }
    return Response.json({ id: 'synthetic-response-' + modelCalls, object: 'response', status: 'completed', model: body.model, output: [{ type: 'message', id: 'synthetic-message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: JSON.stringify({ topics: [topic(descriptor.topicKey)] }), annotations: [] }] }], usage: { input_tokens: 100, output_tokens: 20, input_tokens_details: { cached_tokens: 10 }, output_tokens_details: { reasoning_tokens: 5 } } });
  }
  if (url.origin !== 'https://compiled-learn.invalid' || !url.pathname.startsWith('/rest/v1/')) throw new Error('Unexpected compiled destination');
  const name = url.pathname.slice('/rest/v1/'.length), rows = tables[name]; if (!rows) throw new Error('Unexpected compiled table');
  const matches = row => [...url.searchParams].every(([key, value]) => {
    if (['select', 'on_conflict', 'order', 'limit', 'columns'].includes(key)) return true;
    if (value.startsWith('eq.')) return String(row[key]) === value.slice(3);
    if (value.startsWith('in.')) return value.slice(4, -1).split(',').map(v => v.replaceAll('"', '')).includes(String(row[key]));
    if (value.startsWith('lte.')) return true;
    throw new Error('Unsupported compiled filter');
  });
  let selected = rows.filter(matches);
  if (req.method === 'POST') {
    const body = await req.json(); selected = [];
    for (const item of Array.isArray(body) ? body : [body]) {
      const keys = (url.searchParams.get('on_conflict') || 'id').split(',');
      const old = rows.find(row => keys.every(key => item[key] != null && item[key] === row[key]));
      if (old) { if (!req.headers.get('prefer')?.includes('ignore-duplicates')) Object.assign(old, item); selected.push(old); }
      else { const row = { id: crypto.randomUUID(), saved_at: new Date().toISOString(), created_at: new Date().toISOString(), ...item }; rows.push(row); selected.push(row); }
    }
  } else if (req.method === 'PATCH') { const body = await req.json(); selected.forEach(row => Object.assign(row, body)); }
  if (req.method === 'DELETE') tables[name] = rows.filter(row => !matches(row));
  if (name === 'saved_articles') selected = selected.map(row => ({ ...row, radiographics_articles: row.radiographics_article_id ? tables.radiographics_articles.find(article => article.id === row.radiographics_article_id) ?? null : null }));
  if (req.method === 'HEAD') return new Response(null, { headers: { 'Content-Range': '0-0/' + selected.length } });
  if (req.headers.get('accept')?.includes('vnd.pgrst.object')) return selected.length === 1 ? Response.json(selected[0]) : Response.json({ code: 'PGRST116', details: '0 rows' }, { status: 406 });
  return Response.json(selected);
};
const wire = globalThis.fetch;
globalThis.fetch = async (...args) => { try { return await wire(...args); } catch (error) { unexpectedRequests++; throw error; } };
const backend = createBackend({ ...(mode === 'http-timeout' ? { learnDeadlineMs: 80, learnGenerationDeadlineMs: 1000 } : mode === 'generation-timeout' ? { learnDeadlineMs: 1000, learnGenerationDeadlineMs: 80 } : {}), resourceAllowedOrigins: ['http://localhost:39000'], learnAllowedOrigins: ['https://compiled-frontend.example.invalid'], shutdownGraceMs: 1000 });
backend.server.on('request', (_req, res) => res.once('close', () => send({ event: 'caller_closed' })));
process.on('message', async msg => {
  try {
    if (msg.command === 'release') { held.get(msg.topicKey)?.(); held.delete(msg.topicKey); }
    if (msg.command === 'drain') await backend.application.drain();
    if (msg.command === 'deactivate') tables.allowed_users[0].is_active = false;
    if (msg.command === 'shutdown') {
      const result = await backend.shutdown(); send({ event: 'stopped', ...result }); process.exit(result.forced ? 1 : 0); return;
    }
    send({ event: 'reply', id: msg.id, modelCalls, unexpectedRequests, pendingWork: backend.application.pendingWork(), ledger: tables.member_api_requests, usage: tables.member_model_usage, topics: tables.knowledge_topics.length });
  } catch { send({ event: 'fixture_failed' }); process.exit(1); }
});
process.on('SIGTERM', () => { void backend.shutdown().then(result => process.exit(result.forced ? 1 : 0), () => process.exit(1)); });
backend.listen().then(({ port }) => send({ event: 'ready', port }), () => process.exit(1));
