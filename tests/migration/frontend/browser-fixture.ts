// Manual cloud-browser fixture. No provider/database traffic leaves controlled doubles.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import type { User } from '@supabase/supabase-js';
import { USER_A, USER_B, deferred, REVIEW } from '../helpers/route-harness';
import { supportingHarness } from '../helpers/supporting-harness';
import { createBackend } from '../../../backend/src/lifecycle';
import { ensureAuthorizedProfile } from '../../../lib/auth/authorization-policy';
import { canManageSecondLookCatalog } from '../../../lib/second-look/catalog';
import { canManageRadiopaedia } from '../../../lib/radiopaedia/topicMapping';
async function main() {
const supporting = supportingHarness(), h = supporting.h;
const wire = h.fetch; h.fetch = async (input,init) => { const response = await wire(input,init); for(const row of h.tables.saved_topics) {row.saved_at ??= new Date().toISOString();row.source ??= 'learn';} for(const row of h.tables.saved_articles) {row.created_at ??= new Date().toISOString();row.radiographics_articles ??= null;} return response; };
let hold=false,gate=deferred(),frontLearnRequests=0,frontSavedRequests=0,frontSupportRequests=0;const network:{method?:string;path:string;status:number}[]=[];
h.provider=async p=>{if(hold)await gate.promise;const d=JSON.parse(p.input[1].content.split('\n').slice(1).join('\n'))[0];return {id:'synthetic-browser',model:p.model,usage:{input_tokens:100,output_tokens:20},output_parsed:{topics:[{topicKey:d.topicKey,title:'Synthetic generated topic',associations:[],imagingPearls:['Synthetic browser pearl'],mimics:[],managementImplications:[],boardPearl:null}]}};};
let bundle='';let backend:ReturnType<typeof createBackend>;
const frontend=createServer(async(req,res)=>{try{
 const path=(req.url??'').split('?')[0];
 if(path==='/__evidence'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({frontLearnRequests,frontSavedRequests,frontSupportRequests,network,modelCalls:h.providerCalls.length,usageRows:h.tables.member_model_usage.length,unexpectedRequests:h.unexpectedRequests.length,pendingWork:backend.application.pendingWork()}));return;}
 if(path==='/__hold'){hold=true;gate=deferred();res.end('{}');return;}if(path==='/__release'){hold=false;gate.resolve();res.end('{}');return;}
 if(path==='/__fail-library'){h.failures.add('saved_articles');res.end('{}');return;}
 if(path==='/__recover-library'){h.failures.delete('saved_articles');res.end('{}');return;}
 if(['/api/saved-topics','/api/saved-articles','/api/library'].includes(path)){frontSavedRequests++;res.writeHead(500);res.end('{}');return;}
 if(path==='/api/becqi'){res.setHeader('Content-Type','application/x-ndjson');res.end(JSON.stringify({type:'delta',text:'Synthetic resource answer.'})+'\n'+JSON.stringify({type:'resources',resources:[{id:'cirrhosis',type:'learn_topic',title:'Cirrhosis',relevanceScore:1,canonicalConceptKeys:['cirrhosis'],matchedConcepts:['cirrhosis'],saveable:true}]})+'\n'+JSON.stringify({type:'done'})+'\n');return;}
 if(['/api/feedback','/api/analytics/events','/api/radiographics/search'].includes(path)){frontSupportRequests++;res.writeHead(500);res.end('{}');return;}
 if(path==='/api/learn'){frontLearnRequests++;res.writeHead(500);res.end('{}');return;}
 if(path==='/api/review'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({...REVIEW,edits:[],learnTopics:[{topicKey:'renal_mass',title:'Renal mass'}]}));return;}
 if(path.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{}');return;}
 if(path==='/fixture.js'){res.setHeader('Content-Type','text/javascript');res.end(bundle);return;}
 if(path==='/globals.css'){res.setHeader('Content-Type','text/css');res.end(await readFile('app/globals.css'));return;}
 if(path.startsWith('/brand/')||path.startsWith('/images/')){res.writeHead(204);res.end();return;}
 res.setHeader('Content-Type','text/html');res.end('<!doctype html><html><head><title>Learn boundary fixture</title><link rel="stylesheet" href="/globals.css"></head><body><div id="root"></div><script src="/fixture.js"></script></body></html>');
 }catch{res.writeHead(500);res.end('Synthetic fixture failed');}});
await new Promise<void>(r=>frontend.listen(0,'0.0.0.0',r));const frontPort=(frontend.address() as any).port;
backend=createBackend({supportAllowedOrigins:[`http://127.0.0.1:${frontPort}`],resourceAllowedOrigins:[`http://127.0.0.1:${frontPort}`],learnAllowedOrigins:[`http://127.0.0.1:${frontPort}`],authDependencies:{verifyToken:async token=>({data:{user:{id:token==='b'?USER_B:USER_A,email:token==='b'?'member1@example.invalid':'member0@example.invalid'} as User},error:null}),authorizeUser:ensureAuthorizedProfile,developerPermission:canManageSecondLookCatalog,mappingPermission:canManageRadiopaedia}});
backend.server.on('request',(req,res)=>res.on('finish',()=>network.push({method:req.method,path:(req.url??'').split('?')[0],status:res.statusCode})));
const {port}=await backend.listen();
const result=await build({entryPoints:['tests/migration/frontend/browser-entry.tsx'],bundle:true,write:false,platform:'browser',format:'iife',jsx:'automatic',define:{'process.env.NODE_ENV':'"development"','process.env.NEXT_PUBLIC_BECQUEREL_API_ORIGIN':JSON.stringify(`http://127.0.0.1:${port}`)},plugins:[{name:'test-only-framework-and-session-adapters',setup(build){build.onResolve({filter:/^next\/(navigation|link)$/},()=>({path:resolve('tests/migration/frontend/navigation.tsx')}));build.onResolve({filter:/\.png$/},()=>({path:'image-data',namespace:'test-image-data'}));build.onLoad({filter:/.*/,namespace:'test-image-data'},()=>({contents:'export default {src:"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADUlEQVQImWNgYGBgAAAABQABh6FO1AAAAABJRU5ErkJggg==",width:1,height:1}',loader:'js'}));build.onResolve({filter:/^next\/image$/},()=>({path:'image',namespace:'test-image'}));build.onLoad({filter:/.*/,namespace:'test-image'},()=>({contents:'import React from "react";export default function Image({priority,fill,...props}){return React.createElement("img",props)}',loader:'jsx',resolveDir:process.cwd()}));build.onResolve({filter:/supabase\/client$/},()=>({path:resolve('tests/migration/frontend/session.ts')}));}}]});bundle=result.outputFiles[0].text;
console.log(JSON.stringify({frontend:`http://127.0.0.1:${frontPort}/revisions?tab=learn&topic=cirrhosis`,backend:`http://127.0.0.1:${port}`}));
async function stop(){hold=false;gate.resolve();await backend.shutdown();await supporting.close();frontend.close();}process.on('SIGTERM',()=>void stop());process.on('SIGINT',()=>void stop());

}
void main().catch(() => { console.error("Synthetic browser fixture startup failed."); process.exit(1); });
