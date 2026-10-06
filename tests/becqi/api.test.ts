import test from 'node:test';
import assert from 'node:assert/strict';
import { becqiError,handleBecqi } from '../../lib/becqi/handler';
import { AuthorizationError, type AuthorizedUser } from '../../lib/auth/authorized-user';
import { BecqiRateLimitError, acquireBecqiGeneration } from '../../lib/becqi/rate-limit';
import { recordModelAttempt,recordModelUsage,context } from '../../lib/member-analytics/context';
import { streamBecqi } from '../../lib/becqi/service';
import { BecqiRequestSchema, buildConversationInput } from '../../lib/becqi/context';
import { internalResourceReply } from '../../lib/becqi/internal-resources';
import { advanceCaseContext } from '../../lib/case-context/derive';
const id='00000000-0000-4000-8000-000000000001';
const input={message:'Synthetic question',sessionId:id,turnNumber:1};
const req=(body:object=input)=>new Request('https://test.invalid/api/becqi',{method:'POST',body:JSON.stringify(body)});
const user={authUser:{id},profile:{}} as AuthorizedUser;
const authorize=async()=>user;
const queue:(()=>Promise<void>)[]=[];
const schedule=(work:()=>Promise<void>)=>{queue.push(work);};
async function flush(){for(const job of queue.splice(0))await job();}
test('API authorization rejects unauthenticated and non-allowlisted users before generation',async()=>{for(const status of [401,403] as const){let generated=false;const r=await handleBecqi(req(),schedule,{authorize:async()=>{throw new AuthorizationError(status);},acquire:async()=>async()=>{},generate:async function*(){generated=true;yield 'bad';}});assert.equal(r.status,status);assert.equal(generated,false);}});
test('stream ledger waits for final usage; failures, limits, invalid input and cancellation contain no clinical text',async()=>{
 const savedFetch=globalThis.fetch,savedUrl=process.env.SUPABASE_URL,savedKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
 process.env.SUPABASE_URL='https://db.invalid';process.env.SUPABASE_SERVICE_ROLE_KEY='fake';
 const writes:Record<string,unknown>[]=[];
 globalThis.fetch=(async(url,options)=>{const target=String(url);if(options?.body)writes.push(JSON.parse(String(options.body)));const body=target.includes('model_pricing')?{id:'price',input_usd_per_million:2,cached_input_usd_per_million:0.1,output_usd_per_million:10}:null;return new Response(JSON.stringify(body),{status:200,headers:{'Content-Type':'application/json'}});}) as typeof fetch;
 try{
  let unlock!:()=>void;const wait=new Promise<void>(r=>unlock=r);let released=0;
  const deps={authorize,acquire:async()=>async()=>{released++;},generate:async function*(){recordModelAttempt();yield 'CLINICAL_MARKER';await wait;recordModelUsage({id:'provider',model:'gpt-6.1-sol',usage:{input_tokens:100,input_tokens_details:{cached_tokens:0},output_tokens:50,output_tokens_details:{reasoning_tokens:10}}} as Parameters<typeof recordModelUsage>[0]);yield ' final';}};
  const result=await handleBecqi(req({...input,message:'CLINICAL_MARKER'}),schedule,deps);
  assert.equal(result.status,200);const reader=result.body!.getReader();assert.match(new TextDecoder().decode((await reader.read()).value),/CLINICAL_MARKER/);
  assert.equal(released,0);const pending=flush();await Promise.resolve();assert.ok(!writes.some(w=>w.outcome==='success'));
  unlock();while(!(await reader.read()).done){}await pending;
  const success=writes.find(w=>w.outcome==='success')!;assert.equal(success.feature,'becqi');assert.equal(success.conversation_turn_number,1);assert.ok(Number(success.duration_ms)>=0);assert.equal(released,1);
  const usage=writes.find(w=>Array.isArray(w)) as unknown as Record<string,unknown>[];assert.equal(usage[0].input_tokens,100);assert.equal(usage[0].output_tokens,50);assert.equal(usage[0].estimated_cost_usd,0.0007);
  assert.doesNotMatch(JSON.stringify(writes),/CLINICAL_MARKER|Synthetic question/);
  const a=advanceCaseContext(null,{report:'Synthetic renal mass.',original:'Synthetic renal mass.',review:null,impressionOnly:null,reviewMode:'full'})!;
  const b=advanceCaseContext(a,{report:'Synthetic CTA chest PE.',original:'Synthetic CTA chest PE.',review:null,impressionOnly:null,reviewMode:'full'},true)!;
  let resume!:()=>void;const paused=new Promise<void>(r=>resume=r);const observed:string[]=[];
  const caseDeps={...deps,generate:async function*(i:import('../../lib/becqi/context').BecqiRequest){observed.push(i.caseContext?.id??'none');yield 'Started';await paused;yield i.caseContext!.report!.currentFindings!;}};
  const streamA=await handleBecqi(req({...input,caseContext:a}),schedule,caseDeps);const readerA=streamA.body!.getReader();await readerA.read();
  // A workspace replacement cannot mutate the already parsed A snapshot.
  a.report!.currentFindings='Changed workspace state';resume();let aText='';while(true){const part=await readerA.read();if(part.done)break;aText+=new TextDecoder().decode(part.value);}assert.match(aText,/Synthetic renal mass/);assert.doesNotMatch(aText,/Changed workspace|CTA chest/);await flush();
  const streamB=await handleBecqi(req({...input,caseContext:b}),schedule,caseDeps);assert.match(await streamB.text(),/CTA chest PE/);await flush();assert.deepEqual(observed,[a.id,b.id]);
  const oversizedCase=advanceCaseContext(null,{report:'c'.repeat(100_000),original:'o'.repeat(100_000),review:null,impressionOnly:null,reviewMode:'full'})!;
  assert.equal((await handleBecqi(req({...input,caseContext:oversizedCase}),schedule,deps)).status,413);await flush();
  const bad=await handleBecqi(req({...input,message:''}),schedule,deps);assert.equal(bad.status,400);await flush();assert.ok(writes.some(w=>w.failure_category==='malformed_request'));
  const limit=await handleBecqi(req(),schedule,{...deps,acquire:async()=>{throw new BecqiRateLimitError(20,true);}});assert.equal(limit.status,429);assert.equal(limit.headers.get('Retry-After'),'20');await flush();assert.ok(writes.some(w=>w.failure_category==='rate_limit'));
  const failed=await handleBecqi(req(),schedule,{...deps,generate:async function*(){yield 'Partial';throw new Error('CLINICAL_MARKER provider payload');}});assert.match(await failed.text(),/"type":"error"/);await flush();assert.ok(writes.some(w=>w.failure_category==='model_error'));assert.doesNotMatch(JSON.stringify(writes),/CLINICAL_MARKER/);
  const interrupted=await handleBecqi(req(),schedule,{...deps,generate:async function*(i,signal){yield 'Partial';await new Promise<void>(resolve=>signal.addEventListener('abort',()=>resolve(),{once:true}));signal.throwIfAborted();}});const rr=interrupted.body!.getReader();await rr.read();await rr.cancel();await flush();assert.ok(writes.some(w=>w.failure_category==='interrupted'));
 }finally{globalThis.fetch=savedFetch;savedUrl===undefined?delete process.env.SUPABASE_URL:process.env.SUPABASE_URL=savedUrl;savedKey===undefined?delete process.env.SUPABASE_SERVICE_ROLE_KEY:process.env.SUPABASE_SERVICE_ROLE_KEY=savedKey;}
});
test('model adapter streams only text and captures terminal usage, interrupted streams remain failures',async()=>{const state={usage:[] as Parameters<typeof context.run>[0]['usage'],attempts:0};const parsed=BecqiRequestSchema.parse(input);const completed={type:'response.completed',response:{id:'response',model:'model',usage:{input_tokens:2,output_tokens:3}}} as any;await context.run(state,async()=>{const text:string[]=[];for await(const delta of streamBecqi(parsed,new AbortController().signal,true,async()=>({async *[Symbol.asyncIterator](){yield {type:'response.output_text.delta',delta:'Hello'} as any;yield completed;}})))text.push(delta);assert.deepEqual(text,['Hello']);});assert.equal(state.attempts,1);assert.equal(state.usage[0].output_tokens,3);await assert.rejects(async()=>{for await(const d of streamBecqi(parsed,new AbortController().signal,true,async()=>({async *[Symbol.asyncIterator](){yield {type:'response.output_text.delta',delta:'Partial'} as any;}})))void d;},/interrupted/);});
test('running request keeps Case A snapshot; next question gets Case B',async()=>{const a=advanceCaseContext(null,{report:'Renal mass.',original:'Renal mass.',review:null,impressionOnly:null,reviewMode:'full'})!;const snapshot=structuredClone(a);const b=advanceCaseContext(a,{report:'CTA chest: PE.',original:'CTA chest: PE.',review:null,impressionOnly:null,reviewMode:'full'},true)!;assert.notEqual(a.id,b.id);assert.equal(snapshot.report?.currentFindings,'Renal mass.');assert.match(BecqiRequestSchema.parse({...input,caseContext:b}).caseContext!.report!.currentFindings!,/PE/);});
test('rate limiter fails closed when its database is unavailable',async()=>{const saved=process.env.SUPABASE_URL,other=process.env.NEXT_PUBLIC_SUPABASE_URL;delete process.env.SUPABASE_URL;delete process.env.NEXT_PUBLIC_SUPABASE_URL;try{await assert.rejects(acquireBecqiGeneration(id,id));}finally{if(saved)process.env.SUPABASE_URL=saved;if(other)process.env.NEXT_PUBLIC_SUPABASE_URL=other;}});

test('timeout errors are categorized without leaking provider text',()=>{const signal=new AbortController();signal.abort('timeout');const error=becqiError(new Error('Synthetic private provider detail'),signal.signal);assert.equal(error.code,'timeout');assert.equal(error.status,504);assert.doesNotMatch(error.message,/private provider/);});

test('resource discovery precedes answering, streams verified cards, and cannot fabricate a model citation',async()=>{
 let lookups=0,generated=0;
 const resource={id:'verified-catalog-id',type:'radiographics_article' as const,title:'Verified catalog title',relevanceScore:3,canonicalConceptKeys:['torsion'],matchedConcepts:['Torsion'],saveable:true};
 const deps={authorize,acquire:async()=>async()=>{},lookup:async()=>{lookups++;return{requested:true,available:true,resources:[resource]};},generate:async function*(){generated++;yield 'Fabricated citation';}};
 const response=await handleBecqi(req({...input,message:'Any suggested readings for this case?'}),()=>{},deps);
 const events=(await response.text()).trim().split('\n').map(line=>JSON.parse(line));
 assert.equal(lookups,1);assert.equal(generated,0);const deltas=events.filter(e=>e.type==='delta');assert.ok(deltas.length>1);assert.equal(deltas.map(e=>e.text).join(''),internalResourceReply({requested:true,available:true,resources:[resource]}));assert.deepEqual(events.find(e=>e.type==='resources').resources,[resource]);assert.equal(events.at(-1).type,'done');assert.doesNotMatch(JSON.stringify(events),/Fabricated|don.t have access/);
 const empty=await handleBecqi(req({...input,message:'Does Becquerel have anything I can save?'}),()=>{},{...deps,lookup:async()=>({requested:true,available:true,resources:[]})});
 const emptyEvents=(await empty.text()).trim().split('\n').map(line=>JSON.parse(line));
 assert.match(emptyEvents.filter(e=>e.type==='delta').map(e=>e.text).join(''),/strong matching resource/);assert.equal(generated,0);
});
