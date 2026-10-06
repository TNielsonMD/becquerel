import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceCaseContext } from '../../lib/case-context/derive';
import { ActiveCaseContextSchema } from '../../lib/case-context/schema';
import { buildConversationInput, BecqiRequestSchema, MAX_INPUT_CHARACTERS, serializeCaseContextForBecqi } from '../../lib/becqi/context';
import { becqiModelParameters } from '../../lib/becqi/service';
import { becqiConfiguration } from '../../lib/becqi/config';
import { resourceSearchConfiguration } from '../../lib/becqi/search';
import { operationalMetadata } from '../../lib/member-analytics/tracking';
import type { WorkspaceCaseState } from '../../lib/case-context/types';
const now='2026-10-05T12:00:00.000Z', id='00000000-0000-4000-8000-000000000001';
const state:WorkspaceCaseState={report:'CT abdomen. Gas in the renal collecting system; no parenchymal gas described.',original:'CT abdomen. Gas in the renal collecting system; no parenchymal gas described.',review:null,impressionOnly:null,reviewMode:'full'};
const request=()=>BecqiRequestSchema.parse({message:'What is the differential?',sessionId:id,turnNumber:1});
test('Full Review uses existing types and current workspace contents',()=>{
 const c=advanceCaseContext(null,{...state,review:{secondLook:[{id:'sl',feedbackId:id,feedbackKey:'renal_gas',findingKey:'renal_gas',associationKey:'parenchymal_gas',title:'Check parenchymal gas',reason:'Distinguish pyelitis.',priority:'high',confidence:'high'}],edits:[],impression:['Collecting system gas.'],studyTags:['ct_abdomen_pelvis'],learnTopics:[]}},false,now,()=>id)!;
 assert.equal(c.review?.secondLook?.length,1); assert.equal(c.report?.currentImpression,'Collecting system gas.');assert.equal(c.study?.modality,'ct');assert.equal(c.version,1);assert.ok(ActiveCaseContextSchema.safeParse(c).success);
});
test('Impression Only preserves only available review fields',()=>{const c=advanceCaseContext(null,{...state,reviewMode:'impression_only',impressionOnly:{impression:['Pyelitis.'],reconciliationAlerts:[]}},false,now,()=>id)!;assert.equal(c.report?.currentImpression,'Pyelitis.');assert.equal(c.review?.secondLook,undefined);assert.deepEqual(c.review,{reconciliationAlerts:[]});});
test('material changes increment versions, stable renders do not, replacement creates a new ID',()=>{
 const a=advanceCaseContext(null,state,false,now,()=>id)!;assert.equal(advanceCaseContext(a,state),a);
 const edited={...state,report:state.report.replace('Gas','Small amount of gas')};const b=advanceCaseContext(a,edited)!;assert.equal(b.id,a.id);assert.equal(b.version,2);assert.match(b.report!.currentFindings!,/Small amount/);
 const replacement=advanceCaseContext(b,{...state,report:'CTA chest: acute pulmonary embolism.',original:'CTA chest: acute pulmonary embolism.'},true,now,()=>id.replace(/1$/,'2'))!;assert.notEqual(replacement.id,b.id);assert.equal(replacement.version,1);assert.equal(advanceCaseContext(replacement,{...state,report:''}),null);
});
test('manual impression change and accepted edits enter current context',()=>{const original='Findings: renal lesion.\nIMPRESSION:\nRenal lesion.';const c=advanceCaseContext(null,{...state,original,report:'Findings: renal cyst.\nIMPRESSION:\nSimple renal cyst.',review:{secondLook:[],edits:[],impression:['Renal lesion.'],learnTopics:[],studyTags:[]}},false,now,()=>id)!;assert.equal(c.report?.currentImpression,'Simple renal cyst.');assert.match(c.report!.currentFindings!,/renal cyst/);});
test('serializer omits UI metadata, IDs from edits, feedback state and redundant reports',()=>{const c=advanceCaseContext(null,state,false,now,()=>id)!;const text=serializeCaseContextForBecqi(c);assert.doesNotMatch(text,/createdAt|feedbackId|utilityState|css/i);assert.equal(text.split(state.report).length,2);});
test('recent follow-up context is bounded, current question preserved, current case comes last',()=>{
 const input={...request(),message:'Which would you favor?',history:Array.from({length:20},(_,i)=>({role:i%2?'assistant' as const:'user' as const,content:'x'.repeat(10_000),caseContextId:id})),caseContext:advanceCaseContext(null,state,false,now,()=>id)!};
 const result=buildConversationInput(input);assert.ok(result.length<22);assert.ok(result.map(m=>m.content).join('').length<=MAX_INPUT_CHARACTERS);assert.match(result[0].content,/supersedes clinical details/);assert.match(result.at(-1)!.content,/CURRENT CASE DATA/);assert.ok(result.at(-1)!.content.endsWith(input.message));
});
test('oversized clinical case is rejected whole rather than truncated',()=>{const c=advanceCaseContext(null,{...state,original:'o'.repeat(100_000),report:'c'.repeat(100_000)},false,now,()=>id)!;assert.throws(()=>buildConversationInput({...request(),caseContext:c}),/too large/);});
test('configuration is independent and Responses parameters use medium and store false with no tools',()=>{
 const saved={model:process.env.OPENAI_BECQI_MODEL,effort:process.env.OPENAI_BECQI_REASONING};delete process.env.OPENAI_BECQI_MODEL;delete process.env.OPENAI_BECQI_REASONING;
 try{assert.deepEqual(becqiConfiguration(),{model:'gpt-6.1-sol',reasoningEffort:'medium'});const params=becqiModelParameters(request());assert.equal(params.store,false);assert.equal(params.reasoning?.effort,'medium');assert.equal(params.tools,undefined);assert.equal(params.previous_response_id,undefined);process.env.OPENAI_BECQI_MODEL='dedicated';process.env.OPENAI_BECQI_REASONING='high';assert.equal(becqiConfiguration().model,'dedicated');assert.equal(becqiConfiguration().reasoningEffort,'high');process.env.OPENAI_BECQI_REASONING='none';assert.throws(becqiConfiguration);}
 finally{for(const [key,val] of Object.entries({OPENAI_BECQI_MODEL:saved.model,OPENAI_BECQI_REASONING:saved.effort}))val===undefined?delete process.env[key]:process.env[key]=val;}
});
test('search defaults disabled and future settings fail closed without a provider',()=>{const saved=process.env.BECQI_WEB_SEARCH_MODE;try{delete process.env.BECQI_WEB_SEARCH_MODE;assert.equal(resourceSearchConfiguration().available,false);process.env.BECQI_WEB_SEARCH_MODE='live';assert.equal(resourceSearchConfiguration().effectiveMode,'disabled');}finally{saved===undefined?delete process.env.BECQI_WEB_SEARCH_MODE:process.env.BECQI_WEB_SEARCH_MODE=saved;}});
test('telemetry allowlist excludes clinical fields even if supplied accidentally',()=>{const safe=operationalMetadata({model:'model',has_case_context:true,report:state.report,message:'sensitive',response:'clinical'} as Parameters<typeof operationalMetadata>[0]);assert.doesNotMatch(JSON.stringify(safe),/sensitive|clinical|collecting|report|message|response/);});

test('shift conversation retains prior case turns while the next request uses the new authoritative case',()=>{
 const a=advanceCaseContext(null,state,false,now,()=>id)!;
 const b=advanceCaseContext(a,{...state,report:'CTA chest: acute pulmonary embolism.',original:'CTA chest: acute pulmonary embolism.'},true,now,()=>id.replace(/1$/,'2'))!;
 const history=[{role:'user' as const,content:'Discuss collecting system gas.',caseContextId:a.id,caseContextVersion:a.version},{role:'assistant' as const,content:'Prior visible discussion of pyelitis.',caseContextId:a.id,caseContextVersion:a.version}];
 const conversation=buildConversationInput({...request(),history,caseContext:b});
 assert.match(conversation[1].content,/Discuss collecting system gas/);
 assert.match(conversation[2].content,/Prior visible discussion/);
 assert.match(conversation.at(-1)!.content,/acute pulmonary embolism/);
 assert.doesNotMatch(conversation.at(-1)!.content,/collecting system gas|pyelitis/);
 assert.match(conversation[0].content,/supersedes clinical details/);
});
