import type {ServerResponse} from 'node:http';
import {validateClinicalResponse} from '../../../lib/clinical/response-contract';
import {PRIMARY_STREAM_TYPE,HEARTBEAT_MS,KEEPALIVE_LIMIT,boundedResultJson,PrimaryStreamError,type PrimaryErrorCode,type PrimaryFrame} from '../../../lib/clinical/stream-contract';
export type PrimaryStreamHooks = {admit():Promise<void>;finalize(body:unknown,status:number):{body:unknown;status:number}};
/** One writer; at most one blocked heartbeat, with no accumulating interval queue. */
export function primaryStream(response:ServerResponse,signal:AbortSignal,operation:'review'|'impression',track:<T>(p:Promise<T>)=>Promise<T>,cancel:()=>void){
 let started=false,closed=false,timer:ReturnType<typeof setTimeout>|undefined,pending:Promise<void>=Promise.resolve(),finishing:Promise<void>|undefined,count=0,next=0;
 const stopTimer=()=>{if(timer!==undefined){clearTimeout(timer);timer=undefined;}};
 const write=async(frame:PrimaryFrame,terminal=false)=>{
  if(response.destroyed||response.writableEnded)throw new PrimaryStreamError();
  if(!terminal)signal.throwIfAborted();
  if(response.write(JSON.stringify(frame)+'\n'))return;
  if(terminal&&signal.aborted)return; // small terminal remains in Node's bounded writable buffer
  await new Promise<void>((resolve,reject)=>{
   const clean=()=>{response.off('drain',drain);response.off('close',fail);response.off('error',fail);signal.removeEventListener('abort',fail);};
   const drain=()=>{clean();resolve();};const fail=()=>{clean();reject(new PrimaryStreamError());};
   response.once('drain',drain);response.once('close',fail);response.once('error',fail);signal.addEventListener('abort',fail,{once:true});
   if(signal.aborted||response.destroyed)fail();
  });
 };
 const finish=(frame:PrimaryFrame):Promise<void>=>{
  if(finishing)return finishing;closed=true;stopTimer();signal.removeEventListener('abort',abort);
  finishing=(async()=>{await pending.catch(()=>{});try{if(!response.destroyed&&!response.writableEnded)await write(frame,true);}catch{cancel();}finally{if(!response.destroyed&&!response.writableEnded)response.end();}})();
  return finishing;
 };
 const abort=()=>{if(started)track(finish({v:1,type:'error',code:signal.reason==='review_timeout'||signal.reason==='impression_timeout'?'operation_timeout':signal.reason==='server_shutdown'?'server_shutdown':'interrupted'}));};
 const arm=()=>{if(closed)return;timer=setTimeout(()=>{
  timer=undefined;if(closed)return;
  pending=write({v:1,type:'keepalive'}).then(()=>{if(++count>=KEEPALIVE_LIMIT){cancel();return;}next=Math.max(next+HEARTBEAT_MS,performance.now()+1);arm();},()=>{cancel();});track(pending);
 },Math.max(1,next-performance.now()));};
 const hooks:PrimaryStreamHooks={
  async admit(){signal.throwIfAborted();started=true;response.writeHead(200,{'Content-Type':PRIMARY_STREAM_TYPE,'Cache-Control':'no-store, max-age=0, no-transform','X-Content-Type-Options':'nosniff','X-Accel-Buffering':'no'});response.flushHeaders();signal.addEventListener('abort',abort,{once:true});
   try{await write({v:1,type:'keepalive'});count=1;next=performance.now()+HEARTBEAT_MS;arm();}catch(error){cancel();throw error;}
  },
  finalize(body,status){if(status!==200)return{body,status};try{validateClinicalResponse(operation,body);boundedResultJson(body);return{body,status};}catch(error){return{status:502,body:{error:{code:error instanceof PrimaryStreamError?error.code:'invalid_result',message:'Clinical delivery could not be confirmed.'}}};}},
 };
 return{hooks,get started(){return started;},async complete(result:Response){
  if(!started)return;
  let frame:PrimaryFrame;try{const body=await result.json();frame=result.ok?{v:1,type:'result',data:body}:{v:1,type:'error',code:result.status===504?'operation_timeout':result.status===503?'server_shutdown':body?.error?.code==='result_too_large'?'result_too_large':body?.error?.code==='invalid_result'?'invalid_result':'generation_failed'};}catch{frame={v:1,type:'error',code:'invalid_result'};}
  await finish(frame);
 },fail(code:PrimaryErrorCode='interrupted'){return finish({v:1,type:'error',code});}};
}
