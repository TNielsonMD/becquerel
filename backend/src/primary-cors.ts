import type {IncomingMessage,ServerResponse} from 'node:http';
import {reject} from './http';
/** Only Review/Impression. Before authentication, body parsing, accounting and admission. */
export function handlePrimaryCors(request:IncomingMessage,response:ServerResponse,allowed:ReadonlySet<string>):boolean{
 response.setHeader('Vary','Origin, Accept');const origin=request.headers.origin;
 if(origin===undefined&&request.method!=='OPTIONS')return true;
 if(typeof origin!=='string'||!allowed.has(origin)){reject(response,403,'origin_denied');return false;}
 response.setHeader('Access-Control-Allow-Origin',origin);
 response.setHeader('Access-Control-Expose-Headers','Server-Timing, X-Becquerel-Trace-ID');
 if(request.method!=='OPTIONS')return true;
 const raw=request.headers['access-control-request-headers'],headers=typeof raw==='string'?raw.split(',').map(v=>v.trim().toLowerCase()):[];
 if(request.headers['access-control-request-method']!=='POST'||!headers.includes('authorization')||!headers.includes('content-type')||new Set(headers).size!==headers.length||headers.some(v=>!['authorization','content-type','x-becquerel-trace-id'].includes(v))||request.headers['access-control-request-private-network']!==undefined){reject(response,400,'invalid_preflight');return false;}
 response.writeHead(204,{'Cache-Control':'no-store','Access-Control-Allow-Methods':'POST','Access-Control-Allow-Headers':'authorization, content-type, x-becquerel-trace-id',Vary:'Origin, Access-Control-Request-Method, Access-Control-Request-Headers'});response.end();return false;
}
