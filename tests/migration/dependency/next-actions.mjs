import assert from 'node:assert/strict';
import net from 'node:net';
import {writeFileSync} from 'node:fs';
export async function actions({port,cookie,child,event,request}){
 const html=await request('/access-denied');
 const id=html.match(/name="\$ACTION_ID_([a-f0-9]+)"/)?.[1];assert.ok(id,'Production logout form action ID');
 const state=async()=>{child.send({command:'state'});return await event('state');};
 const send=({action=id,body='[]',origin='http://127.0.0.1:'+port,session=true,form=false})=>new Promise((resolve,reject)=>{
  if(form)body='--becquerel-synthetic-boundary\r\nContent-Disposition: form-data; name="$ACTION_ID_'+id+'"\r\n\r\n\r\n--becquerel-synthetic-boundary--\r\n';
  let data='';const s=net.connect({host:'127.0.0.1',port});s.setTimeout(10000,()=>s.destroy(Error('Action test timeout')));s.on('data',b=>data+=b);s.once('error',reject);s.once('end',()=>resolve(data));
  s.once('connect',()=>s.write(`POST /access-denied HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nOrigin: ${origin}\r\n${form?'':'Next-Action: '+action+'\r\n'}Content-Type: ${form?'multipart/form-data; boundary=becquerel-synthetic-boundary':'text/plain;charset=UTF-8'}\r\nContent-Length: ${Buffer.byteLength(body)}\r\nConnection: close\r\n${session?'Cookie: '+cookie+'\r\n':''}\r\n${body}`));
 });
 const records=[];
 for(const [name,options,status]of [
  ['cross-origin denied',{origin:'https://denied.invalid',body:'["synthetic_action_private_marker"]'},500],
  ['unknown action denied',{action:id.slice(0,-1)+(id.endsWith('a')?'b':'a')},409],
  ['malformed action ID denied',{action:'0'.repeat(40)},400],
  ['invalid JSON denied',{body:'{"synthetic_action_private_marker":'},500],
 ]){
  const before=await state(),response=await send(options),after=await state();
  assert.equal(Number(response.split(' ')[1]),status,name);assert.deepEqual(after.effects,before.effects,name+' no mutation');
  assert.ok(!response.includes('synthetic_action_private_marker'));assert.ok(!response.includes('synthetic-server'));records.push({name,status,mutations:0,sanitized:true});
 }
 for(const session of [true,false]){
  const before=await state(),response=await send({session}),after=await state();assert.equal(Number(response.split(' ')[1]),200);assert.match(response,/x-action-redirect: \/;/i);
  const added=after.effects.slice(before.effects.length);assert.ok(added.every(x=>x.table==='auth-logout'&&x.method==='POST'));
  assert.equal(added.length,session?1:0);if(session)assert.match(response,/set-cookie: sb-audit-auth-token=;/i);
  records.push({name:session?'session logout':'anonymous logout is harmless',status:200,authLogoutCalls:added.length,databaseMutations:0});
 }
 const beforeForm=await state(),formResponse=await send({form:true}),afterForm=await state();
 assert.equal(Number(formResponse.split(' ')[1]),303);assert.match(formResponse,/\r\nlocation: \/\r\n/i);
 assert.deepEqual(afterForm.effects.slice(beforeForm.effects.length),[{table:'auth-logout',method:'POST'}]);
 records.push({name:'native logout form',status:303,authLogoutCalls:1,databaseMutations:0});
 writeFileSync('/tmp/2a7-server-actions.json',JSON.stringify({framework:'16.4.1 production build',action:'app/access-denied/page.tsx signOut',records},null,2)+'\n');
 console.log('Task 2A.7 production Server Actions: '+records.length+' checks passed');
}
