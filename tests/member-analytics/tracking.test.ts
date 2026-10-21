import test from 'node:test';
import assert from 'node:assert/strict';
import { trackRequest } from '../../lib/member-analytics/tracking';
import { recordModelAttempt, recordModelUsage } from '../../lib/member-analytics/context';
test('unconfigured analytics preserves successful clinical responses and captures no report body',async()=>{
 const saved={url:process.env.SUPABASE_URL,publicUrl:process.env.NEXT_PUBLIC_SUPABASE_URL,key:process.env.SUPABASE_SERVICE_ROLE_KEY};
 delete process.env.SUPABASE_URL;delete process.env.NEXT_PUBLIC_SUPABASE_URL;delete process.env.SUPABASE_SERVICE_ROLE_KEY;
 const original=console.error;const messages:string[]=[];console.error=(message)=>{messages.push(String(message));};
 try{const response=new Response(JSON.stringify({impression:['existing response']}),{status:200});const result=await trackRequest('user','review',async()=>{recordModelAttempt();recordModelUsage({model:'model',id:'provider',usage:{input_tokens:10,output_tokens:5}});return response;});assert.equal(result,response);assert.equal(messages.length,1);assert.doesNotMatch(messages[0],/existing response|provider|user/);
 const failure=new Response('original error',{status:400});assert.equal(await trackRequest('user','impression',async()=>failure),failure);
 await assert.rejects(trackRequest('user','learn',async()=>{throw new Error('original operation error');}),/original operation error/);
 }finally{console.error=original;for(const [key,value] of Object.entries({SUPABASE_URL:saved.url,NEXT_PUBLIC_SUPABASE_URL:saved.publicUrl,SUPABASE_SERVICE_ROLE_KEY:saved.key})){if(value===undefined)delete process.env[key];else process.env[key]=value;}}
});

// Small local scheduler double: retain and await the actual callbacks passed by
// trackRequest. Rejections propagate; a queued callback is never just discarded.
async function flushScheduled(queue: (() => Promise<void>)[]) {
 while (queue.length) await queue.shift()!();
}

for (const status of [200, 400]) {
 test(`post-response accounting drains before mock teardown (HTTP ${status})`, { timeout: 3000 }, async()=>{
  const saved={url:process.env.SUPABASE_URL,publicUrl:process.env.NEXT_PUBLIC_SUPABASE_URL,key:process.env.SUPABASE_SERVICE_ROLE_KEY,fetch:globalThis.fetch,error:console.error};
  const queue:(()=>Promise<void>)[]=[];
  const started=Promise.withResolvers<void>(),release=Promise.withResolvers<void>();
  const calls:{table:string;method:string;body:any}[]=[];
  const errors:unknown[][]=[];
  let inFlight=0,completed=0;
  let persistence:Promise<void>|undefined;
  console.error=(...args)=>{errors.push(args);};
  globalThis.fetch=async(input,init)=>{
   inFlight++;
   try {
    const request=new Request(input,init),url=new URL(request.url);
    assert.equal(url.origin,'https://analytics-test.invalid');
    const table=url.pathname.slice('/rest/v1/'.length);
    const body=request.method==='GET'?null:await request.json();
    calls.push({table,method:request.method,body});
    if(table==='member_api_requests'&&request.method==='POST'){
     started.resolve();
     await release.promise; // Pending initial insert is observable and releasable.
    } else if(table==='model_pricing'&&request.method==='GET') {
     return Response.json({id:'synthetic-price',input_usd_per_million:2,cached_input_usd_per_million:1,output_usd_per_million:10});
    } else {
     assert.ok(table==='member_api_requests'&&request.method==='PATCH'||table==='member_model_usage'&&request.method==='POST','Unexpected analytics operation');
    }
    return Response.json(null);
   } finally { inFlight--; completed++; }
  };
  process.env.SUPABASE_URL='https://analytics-test.invalid';process.env.SUPABASE_SERVICE_ROLE_KEY='test-only-key';
  const response=new Response('unchanged',{status});
  const running=trackRequest('synthetic-user','review',async()=>{
   recordModelAttempt();
   recordModelUsage({id:'synthetic-provider',model:'synthetic-model',usage:{input_tokens:100,input_tokens_details:{cached_tokens:10},output_tokens:20,output_tokens_details:{reasoning_tokens:3}}});
   return response;
  },task=>queue.push(task));
  try {
   assert.equal(await running,response,'Clinical response must return while the initial insert is blocked.');
   await started.promise;
   assert.equal(queue.length,1);
   assert.equal(inFlight,1);assert.equal(completed,0);
   assert.equal(calls[0].body.outcome,'pending');
   persistence=flushScheduled(queue);
   assert.equal(queue.length,0);
   assert.equal(calls.length,1,'Final accounting waits for the pending initial insert.');
   release.resolve();
   await persistence;
   const finalized=calls.find(call=>call.table==='member_api_requests'&&call.method==='PATCH')!.body;
   assert.equal(finalized.id,calls[0].body.id);
   assert.equal(finalized.user_id,'synthetic-user');
   assert.equal(finalized.outcome,status===200?'success':'failed');
   assert.equal(finalized.http_status,status);assert.equal(finalized.model_calls,1);
   const usage=calls.find(call=>call.table==='member_model_usage')!.body[0];
   assert.equal(usage.request_id,finalized.id);
   assert.equal(usage.input_tokens,100);assert.equal(usage.cached_input_tokens,10);
   assert.equal(usage.output_tokens,20);assert.equal(usage.reasoning_tokens,3);
   assert.ok(Math.abs(usage.estimated_cost_usd-0.00039)<1e-12);
   assert.deepEqual(calls.map(call=>[call.table,call.method]),[['member_api_requests','POST'],['member_api_requests','PATCH'],['model_pricing','GET'],['member_model_usage','POST']]);
   assert.doesNotMatch(JSON.stringify(calls),/unchanged/);
   assert.deepEqual(errors,[],'Production fail-open logging must not hide a broken fetch double.');
  } finally {
   release.resolve();
   try {
    // Also drain on an assertion failure; restore fetch only after ALL dependent work.
    await running;await flushScheduled(queue);await persistence;
    assert.equal(queue.length,0);assert.equal(inFlight,0);assert.equal(completed,4);
   } finally {
    globalThis.fetch=saved.fetch;console.error=saved.error;
    for(const [key,value] of Object.entries({SUPABASE_URL:saved.url,NEXT_PUBLIC_SUPABASE_URL:saved.publicUrl,SUPABASE_SERVICE_ROLE_KEY:saved.key})){if(value===undefined)delete process.env[key];else process.env[key]=value;}
   }
  }
 });
}

test('scheduled callback errors reject the test-only drain rather than disappearing',async()=>{
 const failure=new Error('Synthetic scheduling failure');
 const queue=[async()=>{throw failure;}];
 await assert.rejects(flushScheduled(queue),error=>error===failure);
 assert.equal(queue.length,0);
});
