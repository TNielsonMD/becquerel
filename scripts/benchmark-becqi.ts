import { mkdir,writeFile } from 'node:fs/promises';
import { BECQI_FIXTURES } from '../tests/becqi/fixtures';
import { BecqiRequestSchema } from '../lib/becqi/context';
import { becqiConfiguration } from '../lib/becqi/config';
import { streamBecqi } from '../lib/becqi/service';
import { context,type Usage } from '../lib/member-analytics/context';
import { estimateCost,type Pricing } from '../lib/member-analytics/cost';
import { createAdminClient } from '../lib/supabase/admin';

async function main(){
 if(!process.env.OPENAI_API_KEY)throw new Error('OpenAI key required.');
 const config=becqiConfiguration();
 let pricing:Pricing|null=null;
 try{const result=await createAdminClient().from('model_pricing').select('*').eq('model',config.model).lte('effective_from',new Date().toISOString()).order('effective_from',{ascending:false}).limit(1).maybeSingle();pricing=result.data as Pricing|null;}catch{}
 const rows=[];
 for(const fixture of BECQI_FIXTURES){
  const started=performance.now();let firstTextMs:number|null=null,error:string|null=null,answer='';const state={usage:[] as Usage[],attempts:0};
  const abort=new AbortController();const timer=setTimeout(()=>abort.abort(),240_000);
  try{await context.run(state,async()=>{const input=BecqiRequestSchema.parse({message:fixture.message,caseContext:fixture.caseContext,history:fixture.history??[],sessionId:crypto.randomUUID(),turnNumber:fixture.history?.length?2:1});for await(const delta of streamBecqi(input,abort.signal,true)){firstTextMs??=performance.now()-started;answer+=delta;}});}catch{error=abort.signal.aborted?'timeout':'provider_error';}finally{clearTimeout(timer);}
  const usage=state.usage[0];
  const row={fixture:fixture.id,latencyMs:performance.now()-started,firstTextMs,inputTokens:usage?.input_tokens??null,cachedInputTokens:usage?.cached_input_tokens??null,outputTokens:usage?.output_tokens??null,reasoningTokens:usage?.reasoning_tokens??null,costUsd:usage?estimateCost(usage,pricing):null,error,checks:fixture.checks?.map(c=>({label:c.label,pass:!error&&(c.absent?!c.pattern.test(answer):c.pattern.test(answer))}))??[]};
  rows.push(row);console.log(`${fixture.id}: ${(row.latencyMs/1000).toFixed(2)}s ${error??'complete'}`);
 }
 const completed=rows.filter(r=>!r.error),latencies=completed.map(r=>r.latencyMs).sort((a,b)=>a-b);
 const average=(values:(number|null)[])=>{const usable=values.filter((v):v is number=>v!==null);return usable.length?usable.reduce((a,b)=>a+b,0)/usable.length:null;};
 const percentile=(p:number)=>latencies[Math.min(latencies.length-1,Math.ceil(latencies.length*p)-1)]??null;
 const summary={n:rows.length,successful:completed.length,meanLatencyMs:average(latencies),p50Ms:percentile(.5),p90Ms:percentile(.9),p95Ms:percentile(.95),meanFirstTextMs:average(completed.map(r=>r.firstTextMs)),meanInputTokens:average(completed.map(r=>r.inputTokens)),meanOutputTokens:average(completed.map(r=>r.outputTokens)),meanCachedInputTokens:average(completed.map(r=>r.cachedInputTokens)),meanReasoningTokens:average(completed.map(r=>r.reasoningTokens)),meanCostUsd:average(completed.map(r=>r.costUsd)),errorRate:rows.filter(r=>r.error).length/rows.length,clinicalChecksPassed:rows.flatMap(r=>r.checks).filter(c=>c.pass).length,clinicalChecksTotal:rows.flatMap(r=>r.checks).length};
 const payload={configuration:config,generatedAt:new Date().toISOString(),boundary:'In-process real Responses stream through final usage. Includes provider latency; excludes browser/network/auth/rate-limit/Library overhead. Synthetic PHI-free fixtures only. Output text is evaluated in memory and never written.',pricingSource:pricing?'existing model_pricing ledger':'unavailable; costs remain unknown',summary,runs:rows};
 await mkdir('latency-results',{recursive:true});await writeFile('latency-results/becqi-latest.json',JSON.stringify(payload,null,2)+'\n');await writeFile('latency-results/becqi-latest.md',`# Becqi v1 benchmark\n\nModel: ${config.model}; reasoning: ${config.reasoningEffort}.\n\n${payload.boundary}\n\n\`\`\`json\n${JSON.stringify(summary,null,2)}\n\`\`\`\n\nPricing: ${payload.pricingSource}. N=10 is a small baseline, not a clinical validation. Synthetic heuristics need radiologist review.\n`);
 console.log(JSON.stringify(summary));
}
main().catch(()=>{console.error('Becqi benchmark could not run. Check configuration and connection.');process.exitCode=1;});
