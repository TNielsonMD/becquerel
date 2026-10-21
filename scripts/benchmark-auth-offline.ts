/** Offline transport benchmark. Run unchanged at the recorded checkpoint and at Task 4D.
 * Artificial transport delay is NOT a Supabase/Azure latency measurement. */
import { performance } from 'node:perf_hooks';
import { setTimeout as delay } from 'node:timers/promises';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import Module from 'node:module';
import { dirname } from 'node:path';
import ts from 'typescript';
import { execFileSync } from 'node:child_process';
import { RouteHarness, USER_A, USER_B, requireLocal } from '../tests/migration/helpers/route-harness';
if (process.env.NODE_ENV !== 'test') throw new Error('Offline synthetic benchmark requires NODE_ENV=test and offline-preload.');
// Load the exact checkpoint modules in this isolated benchmark process only.
// No checkout, source rewrite, environment file or provider credential is needed.
const checkpoint='0a87e552a9e8aed6bf9200f857c7be84dd8d7faf';
const baseline=process.argv.includes('--baseline');
const source=(path:string)=>baseline?execFileSync('git',['show',checkpoint+':'+path],{encoding:'utf8'}):readFileSync(path,'utf8');
if(baseline)for(const path of ['lib/auth/authorization-policy.ts','lib/auth/bearer-user.ts']){
  const filename=requireLocal.resolve('./'+path), entry=new Module(filename) as any;
  entry.filename=filename;entry.paths=(Module as any)._nodeModulePaths(dirname(filename));
  requireLocal.cache[filename]=entry;
  entry._compile(ts.transpileModule(source(path),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,filename);
  entry.loaded=true;
}
const { requireBearerAuthorizedUser, extractBearerToken } = requireLocal('./lib/auth/bearer-user.ts');
const milliseconds = 3, samples = 20;
const quantiles = (values: number[]) => {
  const sorted = [...values].sort((a,b) => a-b);
  return Object.fromEntries([50,90,95].map(p => ['p'+p, Number(sorted[Math.ceil(sorted.length*p/100)-1].toFixed(3))]));
};
async function main() {
const scenarios = ['new_member','repeat_member','sequential','concurrent_same','concurrent_different','developer','mapping','inactive','invalid_token','revoked'] as const;
const results = [];
for (const scenario of scenarios) {
  const h = new RouteHarness().install();
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://migration-db.invalid';
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'synthetic-public';
  let auth = 0; const stages: Record<string, number[]> = {};
  globalThis.fetch = async (input, init) => {
    const request = new Request(input, init), url = new URL(request.url);
    if (url.origin !== 'https://migration-db.invalid') throw new Error('Unexpected benchmark destination');
    const stage = url.pathname === '/auth/v1/user' ? 'verification' : url.pathname.split('/').at(-1)! + ':' + request.method;
    const started = performance.now(); await delay(milliseconds);
    let response: Response;
    if (stage === 'verification') {
      auth++;
      const token = request.headers.get('authorization');
      response = scenario === 'invalid_token' ? Response.json({msg:'Invalid JWT',code:'bad_jwt'}, {status:401}) : Response.json({id: token === 'Bearer b' ? USER_B : USER_A, email: token === 'Bearer b' ? 'member1@example.invalid' : 'member0@example.invalid'});
    } else response = await h.fetch(request);
    (stages[stage] ??= []).push(performance.now()-started); return response;
  };
  const authorize = (token='a') => requireBearerAuthorizedUser('Bearer '+token);
  try {
    if (scenario !== 'new_member' && scenario !== 'invalid_token' && scenario !== 'inactive') { await authorize(); await authorize('b'); }
    if (scenario === 'developer') h.tables.allowed_users[0].can_manage_second_look_catalog = true;
    if (scenario === 'mapping') h.tables.allowed_users[0].can_manage_radiopaedia = true;
    if (scenario === 'inactive' || scenario === 'revoked') h.tables.allowed_users[0].is_active = false;
    auth=0; h.calls.length=0; for (const key of Object.keys(stages)) delete stages[key];
    const times: number[] = []; let failures=0, requests=0;
    const one = async (token='a') => {
      if (scenario === 'new_member') { h.tables.profiles=[]; h.tables.user_preferences=[]; }
      requests++; const start=performance.now();
      try { await authorize(token); } catch { failures++; }
      times.push(performance.now()-start);
    };
    for(let i=0;i<samples;i++) {
      if (scenario.startsWith('concurrent')) await Promise.all([one(),one(scenario==='concurrent_different'?'b':'a')]);
      else await one();
    }
    const counts = Object.fromEntries(['allowed_users','profiles','user_preferences'].map(table => [table, h.calls.filter(c=>c.table===table).length/requests]));
    results.push({scenario, requests, failures, latencyMs:quantiles(times), remoteAuthPerRequest:auth/requests, databaseHttpPerRequest:h.calls.length/requests, mutationRequestsPerRequest:h.calls.filter(c=>c.method!=='GET').length/requests, callsPerTable:counts, stages:Object.fromEntries(Object.entries(stages).map(([key,values])=>[key,{count:values.length,latencyMs:quantiles(values)}]))});
  } finally { await h.close(); }
}
const parse=[]; for(let i=0;i<1000;i++){ const start=performance.now(); extractBearerToken('Bearer synthetic-token'); parse.push(performance.now()-start); }
console.log(JSON.stringify({checkpoint:baseline?checkpoint:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(), baseline, node:process.version, artificialTransportDelayMs:milliseconds, samples, scheduling:'sequential policy stages; two simultaneous requests in concurrency scenarios', sources:Object.fromEntries(['lib/auth/bearer-user.ts','lib/auth/authorization-policy.ts'].map(path=>[path,createHash('sha256').update(source(path)).digest('hex')])), headerParsingMs:quantiles(parse), results},null,2));

}
void main().catch(error => { console.error(error); process.exitCode=1; });
