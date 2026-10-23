import {validateClinicalResponse} from './response-contract';
import {PRIMARY_STREAM_TYPE,FRAME_BYTES,STREAM_BYTES,KEEPALIVE_LIMIT,boundedResultJson,parsePrimaryFrame,PrimaryStreamError,type PrimaryFrame} from './stream-contract';
/** No clinical value escapes until clean EOF and exactly one valid terminal. */
export async function readPrimaryStream(response:Response,operation:'review'|'impression',signal:AbortSignal){
 if(response.headers.get('content-type')?.trim().toLowerCase()!==PRIMARY_STREAM_TYPE||!response.body)throw new PrimaryStreamError('invalid_result');
 const reader=response.body.getReader();let buffer=new Uint8Array(1024),lineBytes=0,total=0,heartbeats=0,terminal:PrimaryFrame|undefined;
 const abort=()=>{void reader.cancel().catch(()=>{});};signal.addEventListener('abort',abort,{once:true});
 try{
  signal.throwIfAborted();
  for(;;){const {done,value}=await reader.read();signal.throwIfAborted();if(done)break;
   total+=value.byteLength;if(total>STREAM_BYTES)throw new PrimaryStreamError();
   let start=0;
   for(let i=0;i<=value.length;i++)if(i===value.length||value[i]===10){
    const segment=value.subarray(start,i);if(lineBytes+segment.length>FRAME_BYTES)throw new PrimaryStreamError();if(lineBytes+segment.length>buffer.length){const grown=new Uint8Array(Math.min(FRAME_BYTES,Math.max(buffer.length*2,lineBytes+segment.length)));grown.set(buffer.subarray(0,lineBytes));buffer=grown;}buffer.set(segment,lineBytes);lineBytes+=segment.length;
    if(i<value.length){if(terminal||lineBytes===0)throw new PrimaryStreamError();
     const frame=parsePrimaryFrame(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(buffer.subarray(0,lineBytes))));buffer=new Uint8Array(1024);lineBytes=0;
     if(frame.type==='keepalive'){if(++heartbeats>KEEPALIVE_LIMIT)throw new PrimaryStreamError();}
     else {if(frame.type==='result'){validateClinicalResponse(operation,frame.data);boundedResultJson(frame.data);}terminal=frame;}
    }start=i+1;
   }
  }
  if(lineBytes||!terminal)throw new PrimaryStreamError();
  if(terminal.type==='error')throw new PrimaryStreamError(terminal.code);
  if(terminal.type!=='result')throw new PrimaryStreamError();
  return validateClinicalResponse(operation,terminal.data);
 }finally{signal.removeEventListener('abort',abort);await reader.cancel().catch(()=>{});reader.releaseLock();}
}
