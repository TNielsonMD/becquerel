import type {BecqiStreamEvent} from './types';
import {becqiStreamEventSchema} from './stream-contract';
const interrupted=()=>new Error('Becqi response was interrupted. Try again.');
export async function readBecqiStream(response:Response,onEvent:(event:BecqiStreamEvent)=>void){
 if(!response.body)throw interrupted();
 const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let buffer='',complete=false;
 try{
  for(;;){const {value,done}=await reader.read();buffer+=done?decoder.decode():decoder.decode(value,{stream:true});
   let newline:number;
   while((newline=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,newline);buffer=buffer.slice(newline+1);if(line.length>100_000)throw interrupted();if(!line.trim())continue;if(complete)throw interrupted();
    let event:BecqiStreamEvent;try{event=becqiStreamEventSchema.parse(JSON.parse(line));}catch{throw interrupted();}
    if(event.type==='error')throw new Error(event.code==='timeout'?'Becqi took too long. Try again.':event.code==='interrupted'?'Response stopped.':"Becqi couldn't complete that response. Try again.");
    if(event.type==='done')complete=true;onEvent(event);
   }
   if(buffer.length>100_000)throw interrupted();if(done)break;
  }
  if(!complete||buffer.trim())throw interrupted();
 }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
}
