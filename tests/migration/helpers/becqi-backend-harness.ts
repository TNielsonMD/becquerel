import {privilegedHarness} from './privileged-harness';
export const BECQI_INPUT={message:'Discuss the synthetic renal finding.',sessionId:'00000000-0000-4000-8000-000000000001',turnNumber:1};
export const TERMINAL={type:'response.completed',response:{id:'synthetic-becqi-response',model:'gpt-6.1-sol',usage:{input_tokens:100,output_tokens:20,input_tokens_details:{cached_tokens:10},output_tokens_details:{reasoning_tokens:3}}}};
export function becqiHarness(){const h=privilegedHarness(),leases=new Map<string,string>();let limit:undefined|{retry_after:number;concurrent:boolean};
 h.rpc=async(name,body)=>{if(name==='acquire_becqi_generation'){if(limit)return {allowed:false,...limit};if(leases.has(body.p_user_id))return{allowed:false,retry_after:2,concurrent:true};leases.set(body.p_user_id,body.p_request_id);return{allowed:true};}if(name==='release_becqi_generation'){if(leases.get(body.p_user_id)===body.p_request_id)leases.delete(body.p_user_id);return null;}throw new Error('Unexpected Becqi RPC');};
 return Object.assign(h,{leases,setLimit:(value:typeof limit)=>{limit=value;}});
}
