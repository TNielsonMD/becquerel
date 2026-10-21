// Test-only controlled session timing. Never imported by production code.
import {createClient as base,setIdentity} from './session';export {setIdentity};
let held=false;const waiting=new Set<()=>void>();export function holdSession(){held=true;}export function releaseSession(){held=false;for(const release of waiting)release();waiting.clear();}
export function createClient(){const client=base();return{auth:{...client.auth,getSession:async()=>{if(held)await new Promise<void>(resolve=>waiting.add(resolve));return client.auth.getSession();}}};}
