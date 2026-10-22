import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {createBackend} from '../../../backend/src/lifecycle';
import {privilegedPaths} from '../../../lib/developer-database/privileged-contracts';
import {supportingPaths} from '../../../lib/supporting/contracts';
import {request} from '../backend/raw-http';
async function main(){
const origin='https://frontend.invalid',observations:any[]=[];let auth=0;
const backend=createBackend({primaryAllowedOrigins:[origin],learnAllowedOrigins:[origin],resourceAllowedOrigins:[origin],supportAllowedOrigins:[origin],developerAllowedOrigins:[origin],becqiAllowedOrigins:[origin],authDependencies:{verifyToken:async()=>{auth++;throw Error('Unexpected audit verification');},authorizeUser:async()=>{throw Error('Unexpected audit authorization');},developerPermission:async()=>false,mappingPermission:async()=>false}});
const {port}=await backend.listen(),{allowBackendPort}=await import('../backend/loopback-preload.mjs' as string),revoke=allowBackendPort(port);
try{
 const routes=[...Object.values(privilegedPaths).map(c=>({path:c.path,methods:[...c.methods]})),...Object.values(supportingPaths).map(path=>({path,methods:['POST']})),...['/api/review','/api/impression','/api/learn','/api/becqi'].map(path=>({path,methods:['POST']})),...['/api/saved-topics','/api/saved-articles','/api/library'].map(path=>({path,methods:path==='/api/library'?['GET']:['GET','POST','DELETE']}))];
 assert.equal(routes.length,19);
 for(const route of routes){const headers=['Origin: '+origin,'Access-Control-Request-Method: '+route.methods[0],'Access-Control-Request-Headers: authorization, content-type'];const options=await request(port,route.path,headers,'OPTIONS');assert.equal(options.status,204);assert.equal(options.headers['access-control-allow-origin'],origin);assert.equal(options.headers['access-control-allow-credentials'],undefined);const denied=await request(port,route.path,['Origin: https://unapproved.invalid','Access-Control-Request-Method: '+route.methods[0],'Access-Control-Request-Headers: authorization, content-type'],'OPTIONS');assert.equal(denied.status,403);const unknown=await request(port,route.path,['Origin: '+origin,'Access-Control-Request-Method: '+route.methods[0],'Access-Control-Request-Headers: authorization, x-unapproved'],'OPTIONS');assert.equal(unknown.status,400);const unauthorized=await request(port,route.path,['Origin: '+origin],route.methods[0]);assert.equal(unauthorized.status,401);assert.equal(unauthorized.headers['access-control-allow-origin'],origin);observations.push({path:route.path,preflight:options.status,unapprovedOrigin:denied.status,unexpectedHeader:unknown.status,missingBearer:unauthorized.status});}
 assert.equal(auth,0);backend.application.stopAcceptingRequests();
 for(const path of ['/api/learn','/api/library','/api/saved-topics','/api/saved-articles','/api/review','/api/becqi','/api/developer/model-pricing']){const response=await request(port,path,['Origin: '+origin],path.includes('library')||path.includes('saved-')?'GET':'POST');assert.equal(response.status,503);const hasCors=response.headers['access-control-allow-origin']===origin;assert.equal(hasCors,!['/api/learn','/api/library','/api/saved-topics','/api/saved-articles'].includes(path));observations.push({finding:hasCors?null:'F009',path,shutdownStatus:response.status,readableCORS:hasCors});}
 assert.equal(backend.application.pendingWork(),0);writeFileSync('/tmp/4g3-http-evidence.json',JSON.stringify({evidence:'E4 actual source dispatcher listening HTTP',routes:observations,authCalls:auth,unexpectedDependencyRequests:0},null,2)+'\n');console.log('19 endpoint families: preflight/origin/header/bearer checks pass; documented F009 reproduced on four shutdown paths.');
}finally{await backend.shutdown();revoke();}

}
void main().catch(error=>{console.error(error);process.exitCode=1;});
