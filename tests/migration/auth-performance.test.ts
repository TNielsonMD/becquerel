import test from 'node:test';
import assert from 'node:assert/strict';
import type { User } from '@supabase/supabase-js';
import { requireBearerAuthorizedUser } from '../../lib/auth/bearer-user';
import { ensureAuthorizedProfile } from '../../lib/auth/authorization-policy';
import { RouteHarness, USER_A, USER_B, deferred, requireLocal } from './helpers/route-harness';

async function fixture(run: (h: RouteHarness) => Promise<void>) {
  const h = new RouteHarness().install();
  const keys = ['NEXT_PUBLIC_SUPABASE_URL','NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'];
  const previous = keys.map(key=>process.env[key]);
  process.env.NEXT_PUBLIC_SUPABASE_URL='https://migration-db.invalid'; process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY='synthetic-public';
  globalThis.fetch = async (input,init) => {
    const req=new Request(input,init);
    if(new URL(req.url).pathname==='/auth/v1/user') {
      const b=req.headers.get('authorization')==='Bearer b';
      return Response.json({id:b?USER_B:USER_A,email:b?'member1@example.invalid':'member0@example.invalid'});
    }
    return h.fetch(req);
  };
  try { await run(h); } finally { await h.close(); keys.forEach((key,i)=>{if(previous[i]===undefined)delete process.env[key];else process.env[key]=previous[i];}); }
}
const authorize=(token='a',signal?:AbortSignal)=>requireBearerAuthorizedUser('Bearer '+token,undefined,signal);
const user={id:USER_A,email:'member0@example.invalid'} as User;

test('Optimized production composition: first use provisions; established use has three reads, zero writes, exact context',()=>fixture(async h=>{
  const first=await authorize(); assert.equal(h.calls.length,6);
  assert.equal(h.calls.filter(c=>c.method==='POST').length,2);
  const timestamp=h.tables.profiles[0].updated_at; h.calls=[];
  assert.deepEqual(await authorize(),first);
  assert.deepEqual(h.calls.map(c=>[c.table,c.method]),[['allowed_users','GET'],['profiles','GET'],['user_preferences','GET']]);
  assert.equal(h.tables.profiles[0].updated_at,timestamp);
  assert.deepEqual(Object.keys(await ensureAuthorizedProfile(user)).sort(),['authUser','preferences','profile']);
}));
for(const [developer,mapping] of [[false,false],[true,false],[false,true],[true,true]]) test(`Fresh independent permissions ${developer}/${mapping} without extra queries`,()=>fixture(async h=>{
  h.tables.allowed_users[0].can_manage_second_look_catalog=developer; h.tables.allowed_users[0].can_manage_radiopaedia=mapping;
  const result=await authorize(); assert.deepEqual(result.permissions,{canManageSecondLookCatalog:developer,canManageRadiopaedia:mapping});
  h.tables.allowed_users[0].can_manage_second_look_catalog=false; h.tables.allowed_users[0].can_manage_radiopaedia=false;
  h.calls=[]; assert.deepEqual((await authorize()).permissions,{canManageSecondLookCatalog:false,canManageRadiopaedia:false});
  assert.equal(h.calls.filter(c=>c.table==='allowed_users').length,1);
}));
for(const member of ['unapproved','inactive','revoked']) test(`Fresh membership denial: ${member}`,()=>fixture(async h=>{
  if(member==='revoked')await authorize();
  if(member==='unapproved')h.tables.allowed_users=[];else h.tables.allowed_users[0].is_active=false;
  h.calls=[];await assert.rejects(authorize(),{status:403});assert.equal(h.calls.length,1);assert.equal(h.calls[0].method,'GET');
}));
test('Fresh Auth email replaces stale JWT email; changed email cannot retain former allowlist access',()=>fixture(async h=>{
  await authorize(); h.calls=[];
  globalThis.fetch=async(input,init)=>new URL(String(input)).pathname==='/auth/v1/user'?Response.json({id:USER_A,email:'changed@example.invalid'}):h.fetch(input,init);
  await assert.rejects(authorize(),{status:403});assert.equal(h.calls.length,1);
  assert.match(h.calls[0].query,/changed%40example.invalid/);
}));
test('Allowlist name changes synchronize a profile once, not on later requests',()=>fixture(async h=>{
  await authorize();h.tables.allowed_users[0].first_name='Changed';h.calls=[];
  assert.equal((await authorize()).profile.firstName,'Changed');assert.equal(h.calls.filter(c=>c.method==='POST').length,1);
  h.calls=[];await authorize();assert.equal(h.calls.filter(c=>c.method==='POST').length,0);
}));
for(const missing of ['profiles','user_preferences']) test(`Existing user repairs missing ${missing} without resetting customized preferences`,()=>fixture(async h=>{
  await authorize();h.tables.user_preferences[0].theme='warm';h.tables[missing]=[];h.calls=[];
  const result=await authorize();assert.equal(h.tables[missing].length,1);
  assert.equal(result.preferences.theme,missing==='profiles'?'warm':'refined-blue');
  assert.equal(h.calls.filter(c=>c.method==='POST').length,1);
}));
test('Preference edits remain fresh; no redundant default insert overwrites them',()=>fixture(async h=>{
  await authorize();Object.assign(h.tables.user_preferences[0],{theme:'warm',learn_enabled:false,font_size:'16px',second_look_enabled:false});h.calls=[];
  const result=await authorize();assert.equal(result.preferences.theme,'warm');assert.equal(result.preferences.learnEnabled,false);assert.equal(result.preferences.options.secondLook,false);
  assert.equal(result.preferences.typography.fontSize,'16px');assert.ok(h.calls.every(c=>c.method==='GET'));
}));
for(const [table,method] of [['allowed_users','GET'],['profiles','GET'],['profiles','POST'],['user_preferences','GET'],['user_preferences','POST']]) test(`Fail closed on ${table} ${method} failure`,()=>fixture(async h=>{
  globalThis.fetch=async(input,init)=>{
    const req=new Request(input,init),url=new URL(req.url);
    if(url.pathname==='/auth/v1/user')return Response.json(user);
    if(url.pathname.endsWith('/'+table)&&req.method===method)return Response.json({code:'synthetic',message:'SQL credential private'}, {status:400});
    return h.fetch(req);
  };
  await assert.rejects(authorize(),error=>{assert.equal((error as any).status,500);assert.doesNotMatch(JSON.stringify(error),/SQL credential private/);return true;});
}));
test('Concurrent first use and overlapping users keep unique profiles/preferences and verified attribution',()=>fixture(async h=>{
  const entered=deferred(),release=deferred();let reads=0;const original=globalThis.fetch;
  globalThis.fetch=async(input,init)=>{
    const req=new Request(input,init);const result=await original(req);
    if(new URL(req.url).pathname.endsWith('/profiles')&&req.method==='GET'){
      if(++reads===4)entered.resolve();await release.promise;
    }
    return result;
  };
  const work=Promise.all([authorize(),authorize(),authorize('b'),authorize('b')]);
  try{await entered.promise;}finally{release.resolve();}
  const results=await work;
  assert.deepEqual(results.map(r=>r.authUser.id),[USER_A,USER_A,USER_B,USER_B]);
  for(const table of ['profiles','user_preferences'])assert.deepEqual(h.tables[table].map(r=>r.user_id).sort(),[USER_A,USER_B]);
  assert.equal(results[0].profile.email,'member0@example.invalid');assert.equal(results[2].profile.email,'member1@example.invalid');
}));
test('Concurrent preference customization wins over proposed initialization defaults',()=>fixture(async h=>{
  const original=globalThis.fetch;
  globalThis.fetch=async(input,init)=>{const req=new Request(input,init);const result=await original(req);
    if(new URL(req.url).pathname.endsWith('/user_preferences')&&req.method==='POST')h.tables.user_preferences[0].theme='warm';return result;};
  assert.equal((await authorize()).preferences.theme,'warm');
}));
test('Cookie transport still uses fresh Auth user and shared policy, with exact public fields',()=>fixture(async h=>{
  const cookie=await requireLocal('./lib/auth/authorized-user.ts').requireAuthorizedUser();
  assert.deepEqual(cookie,await ensureAuthorizedProfile(user));
  h.tables.allowed_users[0].is_active=false;await assert.rejects(requireLocal('./lib/auth/authorized-user.ts').requireAuthorizedUser(),{status:403});
}));
