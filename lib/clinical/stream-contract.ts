/** Transport policy approved for Task 2A.6; clinical schemas remain unchanged. */
export const PRIMARY_STREAM_TYPE = 'application/vnd.becquerel.clinical.v1+ndjson';
export const RESULT_BYTES = 8 * 1024 * 1024;
export const FRAME_BYTES = RESULT_BYTES + 256;
export const KEEPALIVE_LIMIT = 256;
export const STREAM_BYTES = FRAME_BYTES + 32 * 1024;
export const HEARTBEAT_MS = 15_000;
export const errorCodes = ['generation_failed','operation_timeout','server_shutdown','result_too_large','invalid_result','interrupted'] as const;
export type PrimaryErrorCode = typeof errorCodes[number];
export type PrimaryFrame = {v:1;type:'keepalive'} | {v:1;type:'result';data:unknown} | {v:1;type:'error';code:PrimaryErrorCode};
export class PrimaryStreamError extends Error {
 constructor(readonly code:PrimaryErrorCode='interrupted'){super('Clinical delivery could not be confirmed.');}
}
export function parsePrimaryFrame(value:unknown):PrimaryFrame {
 if(!value||typeof value!=='object'||Array.isArray(value))throw new PrimaryStreamError();
 const x=value as Record<string,unknown>,keys=Object.keys(x).sort().join(',');
 if(x.v!==1)throw new PrimaryStreamError();
 if(x.type==='keepalive'&&keys==='type,v')return x as PrimaryFrame;
 if(x.type==='result'&&keys==='data,type,v')return x as PrimaryFrame;
 if(x.type==='error'&&keys==='code,type,v'&&errorCodes.includes(x.code as PrimaryErrorCode))return x as PrimaryFrame;
 throw new PrimaryStreamError();
}
/** Count JSON bytes before aggregate serialization; stop at the approved bound.
 * Clinical results are JSON values. This does not bound SDK/provider allocations.
 */
export function boundedResultJson(value:unknown):string {
 let bytes=0;const stack:unknown[]=[value];
 const add=(n:number)=>{bytes+=n;if(bytes>RESULT_BYTES)throw new PrimaryStreamError('result_too_large');};
 while(stack.length){const x=stack.pop();
  if(typeof x==='string'){if(x.length>RESULT_BYTES-bytes)throw new PrimaryStreamError('result_too_large');add(new TextEncoder().encode(JSON.stringify(x)).byteLength);}
  else if(x===null||typeof x==='number'||typeof x==='boolean')add(JSON.stringify(x).length);
  else if(Array.isArray(x)){add(2+Math.max(0,x.length-1));if(stack.length+x.length>RESULT_BYTES)throw new PrimaryStreamError('result_too_large');for(let i=x.length-1;i>=0;i--)stack.push(x[i]);}
  else if(x&&typeof x==='object'){const keys=Object.keys(x).filter(k=>(x as Record<string,unknown>)[k]!==undefined);add(2+Math.max(0,keys.length-1)+keys.length);for(let i=keys.length-1;i>=0;i--){stack.push((x as Record<string,unknown>)[keys[i]],keys[i]);}}
  else throw new PrimaryStreamError('invalid_result');
 }
 return JSON.stringify(value);
}
