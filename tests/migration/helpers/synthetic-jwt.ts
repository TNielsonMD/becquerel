/** Synthetic SDK assessment only. This module is never imported by production. */
import { randomUUID, webcrypto } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { USER_A } from './route-harness';
export async function signingKey(alg: 'ES256' | 'RS256' = 'ES256') {
  const algorithm = alg === 'ES256' ? {name:'ECDSA',namedCurve:'P-256'} : {name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'};
  const pair = await webcrypto.subtle.generateKey(algorithm,true,['sign','verify']) as CryptoKeyPair;
  const kid=randomUUID(),jwk={...await webcrypto.subtle.exportKey('jwk',pair.publicKey),kid,alg,use:'sig'};
  return {pair,kid,jwk,alg};
}
export async function jwt(key: Awaited<ReturnType<typeof signingKey>>, origin: string, claims: Record<string,unknown>={}, header: Record<string,unknown>={}) {
  const encode=(v:unknown)=>Buffer.from(JSON.stringify(v)).toString('base64url');
  const body=encode({alg:key.alg,kid:key.kid,typ:'JWT',...header})+'.'+encode({iss:origin+'/auth/v1',aud:'authenticated',role:'authenticated',sub:USER_A,email:'member0@example.invalid',session_id:'00000000-0000-4000-8000-000000000099',iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+7200,...claims});
  const algorithm=key.alg==='ES256'?{name:'ECDSA',hash:'SHA-256'}:{name:'RSASSA-PKCS1-v1_5'};
  return body+'.'+Buffer.from(await webcrypto.subtle.sign(algorithm,key.pair.privateKey,Buffer.from(body))).toString('base64url');
}
export async function sdkFixture(alg: 'ES256' | 'RS256'='ES256') {
  const key=await signingKey(alg),origin='https://'+randomUUID()+'.invalid';
  let keys=[key.jwk],jwks=0,remote=0,failKeys=false;
  let onKeys:()=>Promise<void>=async()=>{};
  const transport:typeof fetch=async(input,init)=>{
    const request=new Request(input,init),url=new URL(request.url);
    if(url.origin!==origin)throw new Error('Unexpected JWT assessment destination');
    if(url.pathname==='/auth/v1/.well-known/jwks.json'){
      jwks++;await onKeys();return failKeys?Response.json({msg:'Synthetic unavailable'},{status:400}):Response.json({keys});
    }
    if(url.pathname==='/auth/v1/user'){remote++;return Response.json({msg:'Synthetic Auth rejection',code:'bad_jwt'},{status:401});}
    throw new Error('Unexpected JWT assessment path');
  };
  const client=(signal?:AbortSignal)=>createClient(origin,'synthetic-public',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:signal?async(input,init)=>{if(signal.aborted)throw new DOMException('Cancelled','AbortError');const result=await transport(input,{...init,signal});if(signal.aborted)throw new DOMException('Cancelled','AbortError');return result;}:transport}});
  return {key,origin,client,token:(claims:Record<string,unknown>={},header:Record<string,unknown>={})=>jwt(key,origin,claims,header),counts:()=>({jwks,remote}),setKeys:(value:typeof keys)=>{keys=value;},failKeys:()=>{failKeys=true;},onKeys:(callback:()=>Promise<void>)=>{onKeys=callback;}};
}
/** Candidate-only constraints missing from this SDK's local branch; not an approved
 * substitute for fresh getUser email/account data, membership or session policy. */
export function candidateClaimConstraints(claims: Record<string,unknown>,origin:string) {
  const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  return claims.iss===origin+'/auth/v1' && claims.aud==='authenticated' && claims.role==='authenticated' &&
    typeof claims.sub==='string' && uuid.test(claims.sub) && typeof claims.session_id==='string' && uuid.test(claims.session_id) &&
    (claims.nbf===undefined || typeof claims.nbf==='number'&&claims.nbf<=Date.now()/1000);
}
