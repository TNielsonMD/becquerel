import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {privilegedHarness,CONCEPT,MAPPING,ARTICLE,VERSION} from './helpers/privileged-harness';
import {REPORT,USER_A,EXPOSURE,requireLocal,RouteHarness} from './helpers/route-harness';
import {legacyPaths} from './audit4g4c/retirement';
const records:any[]=[],h=privilegedHarness(),base=new RouteHarness(),privilegedFetch=h.fetch;base.tables=h.tables;base.calls=h.calls;base.rpc=(name,body)=>h.rpc(name,body);h.fetch=(input,init)=>{const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url);return /^\/rest\/v1\/(allowed_users|profiles|user_preferences|model_pricing|member_api_requests|member_model_usage)$/.test(url.pathname)?base.fetch(input,init):privilegedFetch(input,init);};
after(()=>h.close());
for(const path of legacyPaths)test('CURRENT unretired cookie handler executes: '+path,async()=>{
 const name=path.slice(5),before=()=>({provider:h.providerCalls.length,db:h.calls.length});
 const client=requireLocal('./lib/ai/client.ts').getOpenAIClient(),embedding=client.embeddings.create;let embeddings=0;
 client.embeddings.create=async()=>{embeddings++;return{data:[{embedding:Array(1536).fill(0)}],usage:{prompt_tokens:2,total_tokens:2}};};
 const rpc=h.rpc;h.rpc=async(name,body)=>{if(name==='acquire_becqi_generation')return{allowed:true,retry_after:0,concurrent:false};if(name==='search_radiographics_articles')return [];if(name==='release_becqi_generation'||name==='record_second_look_feedback')return null;return rpc(name,body);};
 try{
  // Actual cookie adapter still gates anonymous callers before body parsing.
  h.identity=null;let parsed=false;const request=new Request('https://frontend.invalid'+path,{method:'POST',body:'{invalid'});request.json=async()=>{parsed=true;throw Error('must authenticate first');};
  const handlers=h.route(name),method=Object.keys(handlers).find(k=>['GET','POST','PATCH','DELETE'].includes(k))!;
  assert.equal((await handlers[method](request)).status,401);assert.equal(parsed,false);h.member();
  if(name==='radiographics/search')Object.assign(h.tables.radiographics_articles[0],{enrichment_status:'complete',embedding_status:'complete'});
  const start=before();let response:Response;
  if(name==='review'){response=await h.call(name,{report:REPORT,options:{secondLook:false,majorEditsOnly:true}});assert.equal(response.status,200);assert.ok((await response.json()).impression.length);assert.equal(h.providerCalls.length,start.provider+1);}
  else if(name==='impression'){response=await h.call(name,{report:REPORT});assert.equal(response.status,200);assert.ok((await response.json()).impression.length);assert.equal(h.providerCalls.length,start.provider+1);}
  else if(name==='becqi'){response=await h.call(name,{message:'Synthetic teaching request',sessionId:crypto.randomUUID(),turnNumber:1});assert.equal(response.status,200);const text=await response.text();assert.match(text,/"type":"delta"/);assert.match(text,/"type":"done"/);assert.ok(h.providerCalls.length>start.provider);}
  else if(name==='learn'){response=await h.call(name,{topicKeys:['cirrhosis']});assert.equal(response.status,200);assert.equal((await response.json()).topics[0].topicKey,'cirrhosis');}
  else if(name==='feedback'){response=await h.call(name,{exposureId:EXPOSURE,clientEventId:crypto.randomUUID(),feedback:'useful'});assert.equal(response.status,200);assert.equal((await response.json()).persisted,true);}
  else if(name==='analytics/events'){response=await h.call(name,{id:crypto.randomUUID(),action:'impression_view'});assert.equal(response.status,200);assert.equal(h.tables.member_interactions.at(-1)?.user_id,USER_A);}
  else if(name==='radiographics/search'){response=await h.call(name,{query:'Synthetic teaching query'});assert.equal(response.status,200);assert.ok(Array.isArray((await response.json()).results));assert.ok(embeddings>0);}
  else if(name==='saved-topics'){response=await h.call(name,{topicKey:'synthetic_topic',title:'Synthetic topic',description:'Generic authored teaching text'});assert.equal(response.status,200);assert.ok((await (await h.call(name,undefined,'GET')).json()).topicKeys.includes('synthetic_topic'));assert.equal((await h.call(name,{topicKey:'synthetic_topic'},'DELETE')).status,200);assert.equal(h.tables.saved_topics.length,0);}
  else if(name==='saved-articles'){response=await h.call(name,{sourceType:'radiographics',sourceId:ARTICLE});assert.equal(response.status,200);assert.ok((await (await h.call(name,undefined,'GET')).json()).articleKeys.includes('radiographics:'+ARTICLE));assert.equal((await h.call(name,{sourceType:'radiographics',sourceId:ARTICLE},'DELETE')).status,200);assert.equal(h.tables.saved_articles.length,0);}
  else if(name==='developer/database'){response=await h.call(name,{action:'concept_edit',source:'second-look',id:CONCEPT,name:'Updated synthetic concept',expectedUpdated:VERSION},'PATCH',{Origin:'https://frontend.invalid'});assert.equal(response.status,200);assert.equal(h.tables.second_look_concepts[0].display_name,'Updated synthetic concept');}
  else if(name==='developer/second-look'){response=await h.call(name,undefined,'GET');assert.equal(response.status,200);assert.ok(Array.isArray((await response.json()).rows));assert.equal((await h.call(name,{conceptId:CONCEPT,contextScope:'synthetic_scope'},'POST')).status,200);assert.equal((await h.call(name,{action:'validate',conceptId:CONCEPT},'PATCH')).status,200);assert.equal(h.tables.second_look_concepts[0].lifecycle_status,'validated');assert.equal((await h.call(name,{reviewEventId:USER_A,confirmation:'PURGE'},'DELETE')).status,200);}
  else if(name==='radiopaedia-mappings'){response=await h.call(name,{action:'verify',mappingId:MAPPING},'PATCH');assert.equal(response.status,200);assert.equal((await response.json()).mapping.status,'verified');}
  else{response=await h.call(name,{model:'synthetic-cutover',effectiveFrom:'2026-10-22T00:00:00Z',input:2,cachedInput:1,output:10,backfill:false});assert.equal(response.status,200);assert.ok(h.tables.model_pricing.some(p=>p.model==='synthetic-cutover'));}
  await h.flush();assert.ok(h.calls.length>start.db);if(['review','impression','learn','becqi'].includes(name))assert.ok(h.tables.member_api_requests.some(r=>r.feature===name));
  records.push({path,active:true,status:response!.status,cookieAuthorizationExecuted:true,providerInvoked:h.providerCalls.length>start.provider,embeddingInvoked:embeddings>0,databaseExecuted:true,backgroundLedger:h.tables.member_api_requests.some(r=>r.feature===name),rawContentPersistedInEvidence:false});
 }finally{client.embeddings.create=embedding;await h.flush();writeFileSync('/tmp/4g4c-legacy-compatibility.json',JSON.stringify({simulation:false,records},null,2)+'\n');}
});
