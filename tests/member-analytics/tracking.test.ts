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
test('post-response scheduling returns while an analytics fetch is indefinitely stalled',async()=>{
 const saved={url:process.env.SUPABASE_URL,publicUrl:process.env.NEXT_PUBLIC_SUPABASE_URL,key:process.env.SUPABASE_SERVICE_ROLE_KEY,fetch:globalThis.fetch};
 process.env.SUPABASE_URL='https://analytics-test.invalid';process.env.SUPABASE_SERVICE_ROLE_KEY='test-only-key';
 globalThis.fetch=(()=>new Promise<Response>(()=>{})) as typeof fetch;
 const queue:(()=>Promise<void>)[]=[];
 try{const response=new Response('unchanged');const result=await Promise.race([trackRequest('user','review',async()=>response,task=>queue.push(task)),new Promise<null>(resolve=>setTimeout(()=>resolve(null),200))]);assert.equal(result,response);assert.equal(queue.length,1);}finally{globalThis.fetch=saved.fetch;for(const [key,value] of Object.entries({SUPABASE_URL:saved.url,NEXT_PUBLIC_SUPABASE_URL:saved.publicUrl,SUPABASE_SERVICE_ROLE_KEY:saved.key})){if(value===undefined)delete process.env[key];else process.env[key]=value;}}
});
