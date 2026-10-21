'use client';
import {createClient} from '../supabase/client';
import {learnApiOrigin} from '../learn/browser-transport';
type SessionResult={data:{session:{access_token:string;expires_at?:number;user:{id:string}}|null};error:unknown};
export type BecqiTransportDependencies={apiOrigin?:string;pageOrigin?:string;getSession():Promise<SessionResult>;fetch:typeof fetch};
export class BecqiTransportError extends Error {constructor(readonly code:'configuration'|'session'|'permission'|'request'|'network'|'rate_limit'|'concurrent'|'timeout'|'validation'){super(code==='configuration'?'The Becqi backend is not configured.':code==='session'?'Sign in again to ask Becqi.':code==='permission'?'Your account is not authorized to use Becqi.':code==='concurrent'?'Becqi is already responding. Stop that response or wait for it to finish.':code==='rate_limit'?'Becqi is busy. Please wait before asking another question.':code==='timeout'?'Becqi took too long. Try again.':code==='validation'?'Check your message and try again.':"Becqi couldn't complete that response. Try again.");this.name='BecqiTransportError';}}
function observe<T>(promise:Promise<T>,signal:AbortSignal):Promise<T>{return new Promise((resolve,reject)=>{const abort=()=>{signal.removeEventListener('abort',abort);reject(new DOMException('Response stopped.','AbortError'));};signal.addEventListener('abort',abort,{once:true});void promise.then(value=>{signal.removeEventListener('abort',abort);signal.aborted?abort():resolve(value);},()=>{signal.removeEventListener('abort',abort);reject(new BecqiTransportError('network'));});if(signal.aborted)abort();});}
/** One immutable body, one fixed destination, no automatic generation replay. */
export async function requestBecqi(body:string,signal:AbortSignal,owner:string,dependencies?:BecqiTransportDependencies):Promise<Response>{
 signal.throwIfAborted();
 const deps=dependencies??{apiOrigin:process.env.NEXT_PUBLIC_BECQUEREL_API_ORIGIN,pageOrigin:typeof window==='undefined'?undefined:window.location.origin,getSession:()=>createClient().auth.getSession(),fetch:globalThis.fetch};
 let origin:string;try{origin=learnApiOrigin(deps.apiOrigin,deps.pageOrigin);}catch{throw new BecqiTransportError('configuration');}
 async function session(){try{const result=await observe(deps.getSession(),signal),value=result.data?.session;if(result.error||!value?.access_token||value.user.id!==owner||(value.expires_at!==undefined&&value.expires_at*1000<=Date.now()))throw new Error();return value;}catch{signal.throwIfAborted();throw new BecqiTransportError('session');}}
 const current=await session();signal.throwIfAborted();const fetch=deps.fetch;
 const response=await observe(fetch(origin+'/api/becqi',{method:'POST',mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',headers:{Authorization:`Bearer ${current.access_token}`,'Content-Type':'application/json'},body,signal}),signal);
 if(!response.ok){let payload:unknown;try{payload=await observe(response.json(),signal);}catch{}const concurrent=response.status===429&&typeof payload==='object'&&payload!==null&&'error' in payload&&(payload as {error:unknown}).error==='Becqi is already responding. Stop that response or wait for it to finish.';throw new BecqiTransportError(response.status===401?'session':response.status===403?'permission':concurrent?'concurrent':response.status===429?'rate_limit':response.status===504?'timeout':response.status===400?'validation':'request');}
 try{await session();signal.throwIfAborted();if(!response.headers.get('content-type')?.includes('application/x-ndjson'))throw new BecqiTransportError('request');}catch(error){await response.body?.cancel().catch(()=>{});throw error;}
 return response;
}
