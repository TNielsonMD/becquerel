/** SDK/WebCrypto synthetic-key assessment; never a production verifier. */
import { performance } from 'node:perf_hooks';
import { sdkFixture } from '../tests/migration/helpers/synthetic-jwt';
if(process.env.NODE_ENV!=='test')throw new Error('Synthetic offline assessment only');
const q=(v:number[])=>{v.sort((a,b)=>a-b);return Object.fromEntries([50,90,95].map(p=>['p'+p,Number(v[Math.ceil(v.length*p/100)-1].toFixed(3))]));};
async function main(){
 const results=[];
 for(const alg of ['ES256','RS256'] as const){
  const f=await sdkFixture(alg),token=await f.token(),start=performance.now();
  const first=await f.client().auth.getClaims(token);if(first.error)throw first.error;
  const coldMs=performance.now()-start,warm=[];
  for(let i=0;i<100;i++){const start=performance.now();const r=await f.client().auth.getClaims(token);if(r.error)throw r.error;warm.push(performance.now()-start);}
  results.push({alg,coldMs:Number(coldMs.toFixed(3)),warmMs:q(warm),counts:f.counts(),note:'Key generation/signing excluded; cold includes one in-memory JWKS response, not real network; 100 warm verifications across request-local SDK clients.'});
 }
 console.log(JSON.stringify({node:process.version,productionEnabled:false,results},null,2));
}
void main().catch(error=>{console.error(error);process.exitCode=1;});
