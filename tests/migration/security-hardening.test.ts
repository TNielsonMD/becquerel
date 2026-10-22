import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync,readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { resourceLink } from '../../lib/security/resource-link';
import { legacyFailure,LegacyValidationError } from '../../lib/security/legacy-errors';
import { createLatencyTrace,withLatencyTrace } from '../../lib/latency/trace';
import { openAISafeLogger } from '../../lib/ai/client';
import { privilegedHarness,CONCEPT,TARGET,MAPPING } from './helpers/privileged-harness';
import { requireLocal,USER_A } from './helpers/route-harness';
const marker='security_case_sentinel', evidence:any[]=[];
const allowed:any[]=[
 ['radiopaedia','https://www.radiopaedia.org/articles/renal-cell-carcinoma?context='+marker+'#'+marker,'https://radiopaedia.org/articles/renal-cell-carcinoma'],
 ['paper','https://pubmed.ncbi.nlm.nih.gov/12345678/?context='+marker,'https://pubmed.ncbi.nlm.nih.gov/12345678/'],
 ['doi','https://dx.doi.org/10.1000/example?context='+marker,'https://doi.org/10.1000/example'],
 ['radiographics','https://pubs.rsna.org/doi/full/10.1148/rg.230022?context='+marker,'https://pubs.rsna.org/doi/10.1148/rg.230022'],
 ['acr','https://acsearch.acr.org/docs/70546/Narrative/?context='+marker,'https://acsearch.acr.org/docs/70546/Narrative/'],
 ['acr','https://acsearch.acr.org/list/TopicNarrativePdf?topicId=72&patient_context='+marker,'https://acsearch.acr.org/list/TopicNarrativePdf?topicId=72'],
 ['acr','https://www.acr.org/Clinical-Resources/Clinical-Tools-and-Reference/Reporting-and-Data-Systems/LI-RADS#'+marker,'https://www.acr.org/Clinical-Resources/Clinical-Tools-and-Reference/Reporting-and-Data-Systems/LI-RADS'],
];
for(const [source,url,expected]of allowed)test('Canonical resource '+source+' '+new URL(url).pathname,()=>assert.equal(resourceLink(url,source),expected));
for(const url of ['https://unapproved.invalid/'+marker+'?context='+marker,'http://radiopaedia.org/articles/renal-cell-carcinoma','javascript:alert(1)','data:text/plain,case','file:///case','https://radiopaedia.org.evil.invalid/articles/case','https://evil-radiopaedia.org/articles/case','https://user:password@radiopaedia.org/articles/case','https://radiopaedia.org:444/articles/case','https://radiopaedia.org/articles/case/'+marker,'https://pubmed.ncbi.nlm.nih.gov/'+marker,'https://doi.org/10.1000/%3Fcontext%3D'+marker,'https://pubs.rsna.org/clinical/'+marker,'https://acsearch.acr.org/list/TopicNarrativePdf?topicId=72&topicId=73','https://acsearch.acr.org/docs/'+marker+'/Narrative/','https://radiopaedia.org/articles/%252f'+marker,'https://radiopaedia.org/articles/../articles/case','https://radiopaedia.org/articles/case\n?x=y','https://radiopaedia.org/articles/'+ 'x'.repeat(2001),'not a URL'])test('Deny unsafe resource '+url.slice(0,65),()=>assert.equal(resourceLink(url,'catalog'),null));
test('Paper identity and source boundaries cannot silently select another reference',()=>{assert.equal(resourceLink('https://pubmed.ncbi.nlm.nih.gov/123/','paper','456'),null);assert.equal(resourceLink('https://radiopaedia.org/articles/case','paper'),null);});
for(const category of ['report','case_context','access_token','refresh_token','sql','provider_body','operational_id'])test('SDK and legacy diagnostics redact '+category,async()=>{
 const value=marker+'_'+category,logs:unknown[][]=[],oldError=console.error,oldWarn=console.warn;console.error=(...args)=>logs.push(args);console.warn=(...args)=>logs.push(args);
 try{const error=Object.assign(new Error(value),{stack:value,cause:{body:value},code:value});openAISafeLogger.error(error,value);openAISafeLogger.warn(value,error);openAISafeLogger.debug(error);const trace=createLatencyTrace('review');await withLatencyTrace(trace,async()=>{openAISafeLogger.info('retrying connection timed out '+value);});assert.equal(trace.diagnostics.sdkRetries,1);assert.equal(trace.diagnostics.sdkTimeouts,1);assert.deepEqual(trace.diagnostics.sdkRetryReasons,['timeout']);const response=legacyFailure(error,'mutation');assert.equal(response.status,503);assert.equal((await response.json()).code,'mutation_uncertain');assert.ok(!JSON.stringify([logs,trace.diagnostics]).includes(marker));assert.ok(logs.flat().includes('openai_sdk_error'));assert.ok(logs.flat().includes('openai_sdk_warning'));assert.ok(logs.flat().includes('legacy_catalog_mutation_uncertain'));evidence.push({category,markerInOutput:false,codes:['openai_sdk_error','openai_sdk_warning','legacy_catalog_mutation_uncertain']});}finally{console.error=oldError;console.warn=oldWarn;}
});
test('Only trusted pre-mutation validation is a known rejection; acknowledgement parsing stays uncertain',async()=>{assert.equal(legacyFailure(new LegacyValidationError('self_merge'),'mutation').status,400);assert.equal(legacyFailure(new SyntaxError(marker),'mutation').status,503);assert.equal(legacyFailure({code:'P0001',message:'Review event not found or already purged'},'purge').status,404);assert.equal(legacyFailure({code:'P0001',message:'Review event not found or already purged '+marker},'purge').status,503);});
test('Executed legacy handlers sanitize errors after partial mutation and retain preflight validation',async()=>{
 const h=privilegedHarness();try{
  const corpus=requireLocal('./app/api/developer/second-look/route.ts'),mapping=requireLocal('./app/api/radiopaedia-mappings/route.ts');
  const call=(fn:any,body:any)=>fn(new Request('https://frontend.invalid/api',{method:'PATCH',body:JSON.stringify(body)}));
  assert.equal((await call(corpus.PATCH,{action:'merge',conceptId:CONCEPT,targetConceptId:CONCEPT})).status,400);
  const response=await call(mapping.PATCH,{action:'edit',mappingId:MAPPING,url:'https://untrusted.invalid/'+marker});assert.equal(response.status,400);assert.ok(!JSON.stringify(await response.json()).includes(marker));
  const original=h.fetch;h.fetch=async(input,init)=>{const req=new Request(input,init);if(req.url.includes('/rest/v1/second_look_catalog_audit'))return Response.json({message:marker,details:marker,code:'23505'},{status:400});return original(input,init);};
  const partial=await call(corpus.PATCH,{action:'validate',conceptId:CONCEPT});assert.equal(partial.status,503);assert.equal(h.tables.second_look_concepts.find(c=>c.id===CONCEPT)?.lifecycle_status,'validated');assert.ok(!JSON.stringify(await partial.json()).includes(marker));
  h.rpc=async()=>{throw Object.assign(new Error(marker),{code:'raw-db',details:marker});};const purge=await corpus.DELETE(new Request('https://frontend.invalid/api',{method:'DELETE',body:JSON.stringify({reviewEventId:USER_A,confirmation:'PURGE'})}));assert.equal(purge.status,503);assert.ok(!JSON.stringify(await purge.json()).includes(marker));
  evidence.push({legacyHandlers:true,partialMutationPreserved:true,uncertainStatus:503,rawMarkerInResponse:false});
 }finally{await h.close();writeFileSync('/tmp/4g4b-logging-evidence.json',JSON.stringify(evidence,null,2)+'\n');}
});
test('Current security guard and unchanged historical checkpoints pass',()=>{assert.match(execFileSync(process.execPath,['scripts/audit4g4b/checkpoint.mjs'],{encoding:'utf8'}),/Security checkpoint/);});
test('Actual listening Learn/resource shutdown matrix and real Chrome readability',()=>{const output=execFileSync(process.execPath,['--conditions=react-server','--import',resolve('tests/migration/backend/loopback-preload.mjs'),'--import','tsx','tests/migration/audit4g4b/http.ts'],{env:{PATH:process.env.PATH,HOME:process.env.HOME,NODE_ENV:'test',MOCK_AI:'true',BECQUEREL_BROWSER_TEST_MODULE:process.env.BECQUEREL_BROWSER_TEST_MODULE},encoding:'utf8',timeout:30000});assert.match(output,/Shutdown security matrix pass/);});
