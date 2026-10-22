/** Executable Phase 2 design, isolated under tests. No production integration. */
export type ReleasePolicy={schema:1;epoch:number;minimumCapability:number;mode:'observe'|'enforce';expiresAt:number};
export type Decision={state:'inactive'|'current'|'notice'|'update_required'|'unverified';allowNew:boolean;message:string|null;clearWorkspace:false;autoReload:false;replay:false;cancelPending:false};
export function compatibility(armed:boolean,capability:number,input:unknown,now:number,lastEpoch=0):Decision {
 const fixed={clearWorkspace:false,autoReload:false,replay:false,cancelPending:false} as const;
 if(!armed)return{...fixed,state:'inactive',allowNew:true,message:null};
 const p=input as ReleasePolicy|null;
 const valid=p&&typeof p==='object'&&Object.keys(p).sort().join(',')==='epoch,expiresAt,minimumCapability,mode,schema'&&p.schema===1&&Number.isSafeInteger(p.epoch)&&p.epoch>=lastEpoch&&Number.isSafeInteger(p.minimumCapability)&&p.minimumCapability>=1&&p.minimumCapability<=1000&&['observe','enforce'].includes(p.mode)&&Number.isSafeInteger(p.expiresAt)&&p.expiresAt>now&&p.expiresAt<=now+120000;
 if(!valid)return{...fixed,state:'unverified',allowNew:false,message:'Clinical compatibility could not be verified. Existing work remains available to copy. Retry the check deliberately.'};
 if(capability>=p.minimumCapability)return{...fixed,state:'current',allowNew:true,message:null};
 return{...fixed,state:p.mode==='observe'?'notice':'update_required',allowNew:p.mode==='observe',message:'A newer application version is required. Copy unsaved report, impression and chat content before deliberately reloading. Reload clears transient work.'};
}
export async function fetchPolicy(armed:boolean,origin:string,fetcher:typeof fetch):Promise<unknown> {
 if(!armed)return null; // No URL parsing, request, token, cookie or dependency when inactive.
 try{const url=new URL(origin);if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||url.pathname!=='/'||url.port)return null;
  const response=await fetcher(new URL('/clinical-compatibility',url),{method:'GET',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(3000)});
  if(response.status!==200||!response.headers.get('content-type')?.includes('application/json'))return null;
  // Proposed metadata response is bounded independently from clinical payloads.
  const reader=response.body?.getReader();if(!reader)return null;let text='',bytes=0;const decoder=new TextDecoder();
  try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>1024){await reader.cancel();return null;}text+=decoder.decode(value,{stream:true});}return JSON.parse(text+decoder.decode());}finally{reader.releaseLock();}
 }catch{return null;}
}
export type Operation={pending:boolean;submissions:number;outcome:'idle'|'pending'|'completed'|'uncertain'};
export function operation(state:Operation,event:'submit'|'complete'|'disconnect'|'policy_changed',decision:Decision):Operation {
 if(event==='policy_changed')return state;
 if(event==='submit')return decision.allowNew&&!state.pending?{pending:true,submissions:state.submissions+1,outcome:'pending'}:state;
 if(!state.pending)return state;
 return{...state,pending:false,outcome:event==='complete'?'completed':'uncertain'};
}
