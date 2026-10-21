import test from 'node:test';
import assert from 'node:assert/strict';
import { clearBecqiSession,freshSession,sessionKey } from '../../lib/becqi/session';
import { readBecqiStream } from '../../lib/becqi/stream-client';
import { readClinicalRequest } from '../../lib/privacy/prepare';
import { readFileSync } from 'node:fs';
const storage=()=>{const map=new Map<string,string>();return{getItem:(k:string)=>map.get(k)??null,setItem:(k:string,v:string)=>{map.set(k,v);},removeItem:(k:string)=>{map.delete(k);}};};
test('fresh view sessions contain no hidden transcript and have independent conversation IDs',()=>{
 const old=freshSession(); old.messages=[{id:crypto.randomUUID(),role:'assistant',content:'Old synthetic answer',createdAt:new Date().toISOString(),resources:[{id:'paper',type:'radiographics_article',title:'Old card',relevanceScore:3,canonicalConceptKeys:[],matchedConcepts:[],saveable:true}]}];
 const next=freshSession(); assert.notEqual(next.sessionId,old.sessionId); assert.equal(next.turnNumber,0); assert.deepEqual(next.messages,[]);
});
test('reset removes only obsolete chat storage, leaving intentional Library state alone',()=>{
 const db=storage(); db.setItem(sessionKey('u1'),'old transcript'); db.setItem('saved-library-marker','persistent resource');
 const next=clearBecqiSession(db,'u1'); assert.deepEqual(next.messages,[]); assert.equal(db.getItem(sessionKey('u1')),null); assert.equal(db.getItem('saved-library-marker'),'persistent resource');
});
test('UTF-8 deltas stream progressively across transport boundaries',async()=>{const text='{"type":"delta","text":"α"}\n{"type":"done"}\n';const bytes=new TextEncoder().encode(text);const received:string[]=[];await readBecqiStream(new Response(new ReadableStream({start(c){for(const b of bytes)c.enqueue(new Uint8Array([b]));c.close();}})),e=>{received.push(e.type==='delta'?e.text:e.type);});assert.deepEqual(received,['α','done']);});
test('partial streams and explicit errors remain retryable instead of claiming completion',async()=>{await assert.rejects(readBecqiStream(new Response('{"type":"delta","text":"Partial"}\n'),()=>{}),/interrupted/);await assert.rejects(readBecqiStream(new Response('{"type":"error","message":"Try again.","code":"model_error"}\n'),()=>{}),/Try again/);});
test('shared privacy boundary bounds actual bytes even without content-length',async()=>{await assert.rejects(readClinicalRequest(new Request('https://test.invalid',{method:'POST',body:'x'.repeat(200)}),100),/too large/);await assert.rejects(readClinicalRequest(new Request('https://test.invalid',{method:'POST',body:'{'})),/Check your message/);});
test('Becqi retains its mounted conversation across app and browser background changes without transcript storage',()=>{
 const ui=readFileSync('components/BecqiPanel.tsx','utf8'),app=readFileSync('components/BecquerelApp.tsx','utf8');
 assert.match(ui,/clearBecqiSession\(window.sessionStorage/);
 assert.doesNotMatch(ui,/readBecqiSession|persistBecqiSession/);
 const column=readFileSync('components/RevisionsRightColumn.tsx','utf8');
 assert.match(column,/<BecqiPanel \{\.\.\.becqiProps\}/);
 assert.doesNotMatch(column,/viewEpoch|visibilitychange|pagehide|onBlur|onFocus|active &&/);
 assert.doesNotMatch(ui,/localStorage|indexedDB|\/api\/learn|\/api\/review|\/api\/impression|setReport|onApply/);
 assert.match(app,/hidden=\{!\(workspaceTab === "revisions"\)\}/);
 // Changing case context must not supply a React key that remounts the chat.
 assert.doesNotMatch(app,/<RevisionsRightColumn\b[^>]*\bkey=/);
 assert.doesNotMatch(column,/<BecqiPanel\b[^>]*\bkey=/);
 assert.match(ui,/structuredClone\(caseContext\)/);
 assert.match(ui,/status: 'streaming'/);
});
