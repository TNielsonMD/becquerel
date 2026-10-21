// Deliberate test composition OUTSIDE backend/dist. Production startup has no
// synthetic-auth flag, fixture loader, token fallback, or test-module import.
const { createBackend } = require(process.argv[2]);
const user = { id: 'synthetic-compiled-user', email: 'sensitive@example.invalid', user_metadata: { role: 'administrator' } };
// Only test composition supplies synthetic configuration and wire responses.
process.env.SUPABASE_URL = 'https://compiled-db.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'synthetic-compiled-key';
process.env.OPENAI_API_KEY = 'synthetic-compiled-key';
process.env.MOCK_AI = 'false';
const cancelMode = process.argv[3] === 'cancel-provider';
let modelCalls = 0, ledgerFinal = 0, usageRows = 0;
globalThis.fetch = async (input, init) => {
  const req = new Request(input, init); const url = new URL(req.url);
  if (url.origin === 'https://api.openai.com' && url.pathname === '/v1/responses') {
    modelCalls++;
    if (cancelMode) return new Promise((_, reject) => {
      const abort = () => { req.signal.removeEventListener('abort', abort); process.send({ event: 'provider_cancelled' }); reject(new DOMException('Synthetic abort.', 'AbortError')); };
      req.signal.addEventListener('abort', abort, { once: true }); process.send({ event: 'provider_pending' });
      if (req.signal.aborted) abort();
    });
    const body = await req.json();
    if (body.store !== false || body.text.format.name !== 'radiology_impression_only') throw new Error('Compiled provider contract mismatch.');
    return Response.json({ id: 'compiled-response', object: 'response', status: 'completed', model: body.model,
      output: [{ type: 'message', id: 'compiled-message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: JSON.stringify({ impression: ['Synthetic compiled impression.'], reconciliationAlerts: [] }), annotations: [] }] }],
      usage: { input_tokens: 100, output_tokens: 20, input_tokens_details: { cached_tokens: 10 }, output_tokens_details: { reasoning_tokens: 5 } } });
  }
  if (url.origin === 'https://compiled-db.invalid' && url.pathname.startsWith('/rest/v1/')) {
    if (req.method === 'GET') return Response.json([]);
    const body = await req.json();
    if (url.pathname.endsWith('/member_api_requests') && req.method === 'PATCH') {
      if (body.user_id !== user.id || body.outcome !== (cancelMode ? 'failed' : 'success') || body.model_calls !== 1) throw new Error('Compiled ledger mismatch.');
      ledgerFinal++;
    }
    if (url.pathname.endsWith('/member_model_usage')) {
      if (body.length !== 1 || body[0].input_tokens !== 100 || body[0].output_tokens !== 20) throw new Error('Compiled usage mismatch.');
      usageRows += body.length;
    }
    return Response.json([]);
  }
  throw new Error('Unexpected compiled fixture destination.');
};
const backend = createBackend({
  diagnostic: event => console.info(JSON.stringify(event)),
  authDependencies: {
    verifyToken: async token => token === 'synthetic-compiled-token' ? { data: { user }, error: null } : { data: { user: null }, error: null },
    authorizeUser: async authUser => ({ authUser, profile: { userId: authUser.id, email: authUser.email }, preferences: {} }),
    developerPermission: async () => true,
    mappingPermission: async () => false,
  },
});
let closing = false;
const shutdown = () => {
  if (closing) return;
  closing = true;
  backend.shutdown().then(({ forced }) => process.exit(forced || modelCalls !== 1 || ledgerFinal !== 1 || usageRows !== (cancelMode ? 0 : 1) ? 1 : 0), () => process.exit(1));
};
process.on('SIGTERM', shutdown); process.on('SIGINT', shutdown);
backend.listen().then(({ port }) => process.send({ event: 'ready', port }), () => process.exit(1));
