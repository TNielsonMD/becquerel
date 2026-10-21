'use client';
import {z} from 'zod';
import {createClient} from '../supabase/client';
import {learnApiOrigin} from '../learn/browser-transport';
import {ReviewModelSchema} from '../ai/schemas/review';
import {ImpressionOnlyModelSchema} from '../ai/schemas/impression';
import type {ReviewOptions,ReviewResponse,ImpressionOnlyResponse} from '../types';

export type PrimaryClinicalRequest = {operation:'review';report:string;options:ReviewOptions} | {operation:'impression';report:string};
export type ClinicalFailure = 'configuration'|'session'|'authentication'|'membership'|'network'|'timeout'|'unavailable'|'invalid_response'|'generation';
const messages:Record<ClinicalFailure,string>={configuration:'The clinical backend is not configured.',session:'Sign in again to review this report.',authentication:'Your session could not be verified. Sign in again.',membership:'Your account is not currently authorized to review reports.',network:'The clinical backend could not be reached. Completion is uncertain; review again only when ready.',timeout:'The request timed out. Completion is uncertain; review again only when ready.',unavailable:'The clinical backend is unavailable. Please try again when ready.',invalid_response:'The clinical backend returned an invalid response. Completion is uncertain.',generation:'The review could not be completed. Please try again when ready.'};
export class ClinicalTransportError extends Error {constructor(readonly code:ClinicalFailure){super(messages[code]);this.name='ClinicalTransportError';}}
type SessionResult={data:{session:{access_token:string;expires_at?:number;user:{id:string}}|null};error:unknown};
export type ClinicalBrowserDependencies={apiOrigin?:string;pageOrigin?:string;getSession():Promise<SessionResult>;fetch:typeof fetch};
export type ClinicalResponseTiming={onHeaders?(response:Response):void;onComplete?():void};
const paths={review:'/api/review',impression:'/api/impression'} as const;
const reviewSchema=ReviewModelSchema.extend({
 secondLook:ReviewModelSchema.shape.secondLook.element.extend({id:z.string().min(1),feedbackId:z.string().min(1),contextScope:z.string().optional(),utilityState:z.enum(['unrated','useful','not_useful']).optional()}).array().max(4),
 edits:ReviewModelSchema.shape.edits.element.extend({id:z.string().min(1)}).array(),studyTags:z.array(z.string()),
});
/** Validate the existing contract; return original JSON so optional/extension fields are never stripped. */
export function validateClinicalResponse(operation:PrimaryClinicalRequest['operation'],value:unknown):ReviewResponse|ImpressionOnlyResponse {
 if(!value||typeof value!=='object'||Object.hasOwn(value,'error'))throw new ClinicalTransportError('invalid_response');
 if(!(operation==='review'?reviewSchema:ImpressionOnlyModelSchema.passthrough()).safeParse(value).success)throw new ClinicalTransportError('invalid_response');
 return value as ReviewResponse|ImpressionOnlyResponse;
}
function observe<T>(work:Promise<T>,signal:AbortSignal,late?:(value:T)=>void):Promise<T>{return new Promise((resolve,reject)=>{const abort=()=>{signal.removeEventListener('abort',abort);reject(new DOMException('Request cancelled.','AbortError'));};signal.addEventListener('abort',abort,{once:true});void work.then(value=>{signal.removeEventListener('abort',abort);if(signal.aborted){late?.(value);abort();}else resolve(value);},error=>{signal.removeEventListener('abort',abort);reject(error);});if(signal.aborted)abort();});}
/** One explicit submission, fixed path, one fetch. Never replay uncertain generation. */
export async function requestPrimaryClinical(input:PrimaryClinicalRequest,traceId:string,signal:AbortSignal,owner:string,timing:ClinicalResponseTiming={},dependencies?:ClinicalBrowserDependencies):Promise<ReviewResponse|ImpressionOnlyResponse>{
 signal.throwIfAborted();
 if(!Object.hasOwn(paths,input.operation)||!/^[A-Za-z0-9_-]{1,128}$/.test(traceId))throw new ClinicalTransportError('configuration');
 const body=JSON.stringify(input.operation==='review'?{report:input.report,options:{secondLook:input.options.secondLook,majorEditsOnly:input.options.majorEditsOnly}}:{report:input.report});
 const deps=dependencies??{apiOrigin:process.env.NEXT_PUBLIC_BECQUEREL_API_ORIGIN,pageOrigin:typeof window==='undefined'?undefined:window.location.origin,getSession:()=>createClient().auth.getSession(),fetch:globalThis.fetch};
 let origin:string;try{origin=learnApiOrigin(deps.apiOrigin,deps.pageOrigin);}catch{throw new ClinicalTransportError('configuration');}
 async function session(){try{const result=await observe(deps.getSession(),signal),value=result.data?.session;if(result.error||!value?.access_token||value.user?.id!==owner||(value.expires_at!==undefined&&(!Number.isFinite(value.expires_at)||value.expires_at*1000<=Date.now())))throw new Error();return value;}catch{signal.throwIfAborted();throw new ClinicalTransportError('session');}}
 const current=await session();signal.throwIfAborted();let response:Response;
 try{const fetch=deps.fetch;response=await observe(fetch(origin+paths[input.operation],{method:'POST',mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',headers:{Authorization:`Bearer ${current.access_token}`,'Content-Type':'application/json','X-Becquerel-Trace-ID':traceId},body,signal}),signal,value=>{void value.body?.cancel().catch(()=>{});});}catch{signal.throwIfAborted();throw new ClinicalTransportError('network');}
 signal.throwIfAborted();timing.onHeaders?.(response);
 if(!response.ok){void response.body?.cancel().catch(()=>{});throw new ClinicalTransportError(response.status===401?'authentication':response.status===403?'membership':response.status===504?'timeout':[429,503].includes(response.status)?'unavailable':'generation');}
 let result:ReviewResponse|ImpressionOnlyResponse;
 try{if(!/^application\/(?:[\w.-]+\+)?json(?:\s*;|$)/i.test(response.headers.get('content-type')??''))throw new Error();result=validateClinicalResponse(input.operation,await observe(response.json(),signal));}catch{signal.throwIfAborted();void response.body?.cancel().catch(()=>{});throw new ClinicalTransportError('invalid_response');}
 await session();signal.throwIfAborted();timing.onComplete?.();return result;
}
