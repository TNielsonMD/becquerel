import test from 'node:test';
import assert from 'node:assert/strict';
import { sdkFixture, signingKey, jwt, candidateClaimConstraints } from './helpers/synthetic-jwt';
import { deferred } from './helpers/route-harness';

for(const alg of ['ES256','RS256'] as const)test(`Installed SDK verifies synthetic ${alg} explicitly without session; warm key shared across client instances`,async()=>{
  const f=await sdkFixture(alg),token=await f.token();
  const first=await f.client().auth.getClaims(token);assert.equal(first.error,null);assert.ok(first.data);
  assert.equal(candidateClaimConstraints(first.data.claims,f.origin),true);
  const second=await f.client().auth.getClaims(token);assert.equal(second.error,null);
  assert.deepEqual(f.counts(),{jwks:1,remote:0});
});
test('Invalid signature with trusted kid fails locally without remote fallback',async()=>{
  const f=await sdkFixture(),other=await signingKey();
  const forged=await jwt(other,f.origin,{}, {kid:f.key.kid});
  const result=await f.client().auth.getClaims(forged);assert.ok(result.error);assert.equal(result.data,null);assert.deepEqual(f.counts(),{jwks:1,remote:0});
});
test('Expired and malformed JWTs are denied before JWKS fetch',async()=>{
  const f=await sdkFixture();
  for(const token of [await f.token({exp:Math.floor(Date.now()/1000)-1}),'malformed']){
    const result=await f.client().auth.getClaims(token);assert.ok(result.error);assert.equal(result.data,null);
  }
  assert.deepEqual(f.counts(),{jwks:0,remote:0});
});
for(const [name,claims] of [
  ['wrong issuer',{iss:'https://other.invalid/auth/v1'}],['wrong audience',{aud:'service_role'}],['wrong project',{iss:'https://another.supabase.co/auth/v1'}],
  ['missing subject',{sub:undefined}],['service role',{role:'service_role'}],['missing session',{session_id:undefined}],['future nbf',{nbf:Math.floor(Date.now()/1000)+1000}],
] as const)test(`SDK gap assessment: ${name} requires application constraints; local mode remains disabled`,async()=>{
  const f=await sdkFixture();const result=await f.client().auth.getClaims(await f.token(claims));
  assert.equal(result.error,null,'This SDK verifies signature/exp, not these application constraints.');assert.ok(result.data);
  assert.equal(candidateClaimConstraints(result.data.claims,f.origin),false);
});
test('Unknown kid performs JWKS lookup then remote getUser fallback; denial is not successful verification',async()=>{
  const f=await sdkFixture();const result=await f.client().auth.getClaims(await f.token({}, {kid:'unknown'}));
  assert.ok(result.error);assert.equal(result.data,null);assert.deepEqual(f.counts(),{jwks:1,remote:1});
});
test('New kid refreshes JWKS and verifies rotated synthetic signing key',async()=>{
  const f=await sdkFixture();assert.equal((await f.client().auth.getClaims(await f.token())).error,null);
  const rotated=await signingKey();f.setKeys([rotated.jwk]);
  const result=await f.client().auth.getClaims(await jwt(rotated,f.origin));assert.equal(result.error,null);assert.deepEqual(f.counts(),{jwks:2,remote:0});
});
test('JWKS cache expires after SDK ten-minute TTL; existing key removal leads to remote denial',async()=>{
  const f=await sdkFixture(),token=await f.token();assert.equal((await f.client().auth.getClaims(token)).error,null);
  const now=Date.now;f.setKeys([]);
  try{Date.now=()=>now()+11*60*1000;const result=await f.client().auth.getClaims(token);assert.ok(result.error);assert.equal(result.data,null);}
  finally{Date.now=now;}
  assert.deepEqual(f.counts(),{jwks:2,remote:1});
});
test('JWKS retrieval failure fails closed; does not authorize or call user fallback',async()=>{
  const f=await sdkFixture();f.failKeys();const result=await f.client().auth.getClaims(await f.token());assert.ok(result.error);assert.equal(result.data,null);assert.deepEqual(f.counts(),{jwks:1,remote:0});
});
test('Concurrent cold SDK clients make separate key fetches; results and tokens remain independent',async()=>{
  const f=await sdkFixture(),entered=deferred(),release=deferred();let starts=0;
  f.onKeys(async()=>{if(++starts===2)entered.resolve();await release.promise;});
  const work=Promise.all([f.client().auth.getClaims(await f.token()),f.client().auth.getClaims(await f.token({sub:'00000000-0000-4000-8000-000000000002'}))]);
  try{await entered.promise;}finally{release.resolve();}
  const results=await work;assert.ok(results.every(r=>r.error===null));assert.notEqual(results[0].data?.claims.sub,results[1].data?.claims.sub);
  assert.deepEqual(f.counts(),{jwks:2,remote:0});
});
test('Two configured projects isolate SDK key caches; same kid cannot import other project key',async()=>{
  const a=await sdkFixture(),b=await sdkFixture();
  await a.client().auth.getClaims(await a.token());
  const bad=await jwt(a.key,b.origin,{}, {kid:b.key.kid});
  const result=await b.client().auth.getClaims(bad);assert.ok(result.error);assert.equal(result.data,null);assert.deepEqual(b.counts(),{jwks:1,remote:0});
});
test('Legacy symmetric header uses remote verification, never local public-key success',async()=>{
  const f=await sdkFixture();const result=await f.client().auth.getClaims(await f.token({}, {alg:'HS256'}));
  assert.ok(result.error);assert.equal(result.data,null);assert.deepEqual(f.counts(),{jwks:0,remote:1});
});
test('JWKS cancellation waits for non-cooperative transport then fails; no downstream authorization is started',async()=>{
  const f=await sdkFixture(),controller=new AbortController(),entered=deferred(),release=deferred();
  f.onKeys(async()=>{entered.resolve();await release.promise;});
  const work=f.client(controller.signal).auth.getClaims(await f.token());
  try{await entered.promise;controller.abort();}finally{release.resolve();}
  const result=await work;assert.equal(result.data,null);assert.ok(result.error);
  assert.deepEqual(f.counts(),{jwks:1,remote:0});
});

test('Unsigned JWT and API-key-shaped credentials cannot produce SDK-verified claims',async()=>{
  const f=await sdkFixture();
  const encode=(value:unknown)=>Buffer.from(JSON.stringify(value)).toString('base64url');
  for(const token of [encode({alg:'none'})+'.'+encode({sub:'forged',exp:Math.floor(Date.now()/1000)+1000})+'.','sb_secret_SYNTHETIC_NOT_A_JWT']){
    const result=await f.client().auth.getClaims(token);assert.equal(result.data,null);assert.ok(result.error);
  }
});
