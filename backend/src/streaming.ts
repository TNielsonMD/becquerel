import type {ServerResponse} from 'node:http';
import {becqiError} from '../../lib/becqi/execution';
import {json} from './http';
/** One Web frame plus Node's writable buffer; never consume another frame before drain. */
export async function writeBecqiResponse(result:Response,response:ServerResponse,signal:AbortSignal,track:<T>(work:Promise<T>)=>Promise<T>) {
 if(response.destroyed||response.writableEnded){if(result.body)track(result.body.cancel().catch(()=>{}));return;}
 const retry=result.headers.get('Retry-After');if(retry)response.setHeader('Retry-After',retry);
 if(!result.ok||!result.headers.get('content-type')?.includes('application/x-ndjson')) {json(response,result.status,await result.json(),undefined,'no-store, max-age=0');return;}
 const reader=result.body!.getReader();let terminal=false;
 function wait<T>(promise:Promise<T>):Promise<T>{return new Promise((resolve,reject)=>{const abort=()=>{cleanup();reject(new Error('Stream cancelled.'));};const cleanup=()=>signal.removeEventListener('abort',abort);signal.addEventListener('abort',abort,{once:true});void promise.then(value=>{cleanup();signal.aborted?abort():resolve(value);},error=>{cleanup();reject(error);});if(signal.aborted)abort();});}
 async function drain(){if(response.destroyed||response.writableEnded)throw new Error('Closed stream.');await new Promise<void>((resolve,reject)=>{const cleanup=()=>{response.off('drain',ready);response.off('close',closed);response.off('error',closed);signal.removeEventListener('abort',closed);};const ready=()=>{cleanup();resolve();};const closed=()=>{cleanup();reject(new Error('Closed stream.'));};response.once('drain',ready);response.once('close',closed);response.once('error',closed);signal.addEventListener('abort',closed,{once:true});if(signal.aborted||response.destroyed)closed();});}
 try {
  for(;;){const part=await wait(reader.read());if(part.done)break;
   if(response.destroyed||response.writableEnded)break;
   const frame=new TextDecoder().decode(part.value),event=JSON.parse(frame);
   if(!response.headersSent){if(event.type==='error'){json(response,event.code==='timeout'?504:502,{error:event.message,code:event.code},undefined,'no-store, max-age=0');terminal=true;break;}response.writeHead(200,{'Content-Type':'application/x-ndjson','Cache-Control':'no-store, max-age=0','X-Accel-Buffering':'no','X-Content-Type-Options':'nosniff'});response.flushHeaders();}
   if(event.type==='done'||event.type==='error')terminal=true;
   if(!response.write(part.value))await drain();
  }
 }catch(error){if(!response.destroyed&&!response.writableEnded&&!terminal){const safe=becqiError(error,signal.reason==='becqi_timeout'?AbortSignal.abort('timeout'):signal);if(response.headersSent)response.write(JSON.stringify({type:'error',code:safe.code,message:safe.message})+'\n');else json(response,safe.status===499?400:safe.status,{error:safe.message,code:safe.code},undefined,'no-store, max-age=0');}}
 finally {if(!response.destroyed&&!response.writableEnded)response.end();const cancel=reader.cancel().catch(()=>{}).finally(()=>reader.releaseLock());track(cancel);}
}
