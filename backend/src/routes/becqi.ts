import type {IncomingMessage} from 'node:http';
import {executeBecqi} from '../../../lib/becqi/execution';
import {readClinicalJson,BodyError} from '../clinical/body';
/** Authenticated transport adapter; cookie modules never enter this import graph. */
export async function becqi(request: IncomingMessage,userId:string,signal:AbortSignal,schedule:(work:()=>Promise<void>)=>void,track:<T>(work:Promise<T>)=>Promise<T>,timeoutMs:number) {
 try {
  const input=await readClinicalJson(request,signal,600_000);
  signal.throwIfAborted();
  return await executeBecqi(new Request('http://backend.invalid/api/becqi',{method:'POST',body:JSON.stringify(input),signal}),userId,schedule,undefined,{backpressure:true,track,timeoutMs});
 }catch(error){signal.throwIfAborted();if(error instanceof BodyError)return Response.json({error:'Check your message and try again.',code:error.status===413?'oversized_context':'malformed_request'},{status:error.status,headers:{'Cache-Control':'no-store, max-age=0'}});throw error;}
}
