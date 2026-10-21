import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import type { IncomingMessage } from 'node:http';
import { supportingRoute } from '../../backend/src/routes/supporting';
import { RouteHarness, USER_A, EXPOSURE } from './helpers/route-harness';
test('Isolated legacy missing-config acknowledgement is preserved as evidence; Node fails closed', async () => {
  const h = new RouteHarness().install();
  // Deliberately bypass only cookie auth in this synthetic branch test. Real
  // listening authentication and membership are tested elsewhere, unchanged.
  h.stubModule('./lib/auth/authorized-user.ts', { requireAuthorizedUser: async () => ({ authUser: { id: USER_A } }), authErrorResponse: () => Response.json({ error: 'Access unavailable.' }, { status: 401 }) });
  const keys = ['SUPABASE_URL','NEXT_PUBLIC_SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY'] as const;
  const saved = keys.map(key => process.env[key]); const body = { exposureId: EXPOSURE, clientEventId: crypto.randomUUID(), feedback: 'useful' };
  try {
    for (const key of keys) delete process.env[key];
    const legacy = await h.call('feedback', body); assert.equal(legacy.status, 200); assert.deepEqual(await legacy.json(), { ok: true, persisted: false });
    const request = Object.assign(Readable.from([Buffer.from(JSON.stringify(body))]), { headers: {}, method: 'POST', aborted: false }) as unknown as IncomingMessage;
    const node = await supportingRoute(request, 'feedback', USER_A, new AbortController().signal); assert.equal(node.status, 503); assert.deepEqual(await node.json(), { ok: false, error: 'Feedback was not recorded.' }); assert.match(node.headers.get('cache-control')!, /no-store/);
    assert.equal(h.calls.length + h.providerCalls.length, 0);
  } finally { keys.forEach((key, index) => { if (saved[index] === undefined) delete process.env[key]; else process.env[key] = saved[index]; }); await h.close(); }
});

test('Pre-aborted supporting requests begin no database, RPC or embedding work', async () => {
  const h=new RouteHarness().install(), controller=new AbortController();controller.abort();
  try { for(const operation of ['feedback','interaction','search'] as const){const request=Object.assign(Readable.from([Buffer.from('{}')]),{headers:{},method:'POST',aborted:false}) as unknown as IncomingMessage;await assert.rejects(supportingRoute(request,operation,USER_A,controller.signal),(error:any)=>error.name==='AbortError');}assert.equal(h.calls.length+h.providerCalls.length,0); }
  finally{await h.close();}
});
