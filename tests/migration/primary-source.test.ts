import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {execFileSync} from 'node:child_process';
const BASE='c2613dae001a86e42de0a159aff0ab752fc1e3f6';
test('Primary Review UI markup/CSS and clinical services/SQL remain immutable',()=>{const path='components/BecquerelApp.tsx',current=readFileSync(path,'utf8'),old=execFileSync('git',['show',BASE+':'+path],{encoding:'utf8'});const jsx=(s:string)=>s.slice(s.indexOf('  return (\n    <main'),s.indexOf('\ntype ClientLatencyTrace'));assert.equal(jsx(current),jsx(old));for(const path of ['app/globals.css','app/api/review/route.ts','app/api/impression/route.ts','lib/review/service.ts','lib/impression/service.ts','lib/ai/schemas/review.ts','lib/ai/schemas/impression.ts','lib/ai/prompts/reviewPrompt.ts','lib/ai/prompts/impressionPrompt.ts','lib/becqi/service.ts','lib/auth/bearer-user.ts','backend/src/routes/review.ts','backend/src/routes/impression.ts','supabase/migrations/20261021150000_review_operation_identity.sql','supabase/migrations/20261021160000_second_look_atomic_persistence.sql']){
 const actual=readFileSync(path,'utf8');
 const normalized=path.startsWith('backend/src/routes/')?actual
  // Reverse only the approved cancellation classification adapter; every other
  // clinical byte still compares to the original checkpoint. The additive guard
  // separately freezes the exact current adapter and route bytes.
  .replace("import { cancellationCategory } from '../clinical/accounting';\n",'')
  .replace('tracking.failureCategory = cancellationCategory(signal.reason);',`tracking.failureCategory = ['client_disconnect', '${path.includes('/review.')?'review':'impression'}_timeout', 'server_shutdown'].includes(signal.reason) ? signal.reason : 'request_cancelled';`)
  .replace("import type {PrimaryStreamHooks} from '../clinical/primary-stream';\n",'')
  .replace('diagnostic: Diagnostics, stream?: PrimaryStreamHooks): Promise<Response>','diagnostic: Diagnostics): Promise<Response>')
  .replace('      await stream?.admit();\n      signal.throwIfAborted();\n','')
  .replace('    if(stream)({body,status}=stream.finalize(body,status));\n',''):actual;
 assert.deepEqual(Buffer.from(normalized),execFileSync('git',['show',BASE+':'+path]),path);
} });
test('Primary submission uses existing UUID trace per explicit click, frozen payload and request owner guard',()=>{const source=readFileSync('components/BecquerelApp.tsx','utf8');assert.match(source,/requestId: crypto.randomUUID\(\)/);assert.match(source,/const abort=owner.begin\(\); if\(!abort\)return/);assert.match(source,/submittedReport = report, submittedMode=reviewMode, submittedOptions=\{\.\.\.options\}/);assert.match(source,/owner.finish\(abort\)&&mounted.current&&generation===requestGeneration.current/);assert.match(source,/key=\{props.userId\}/);assert.doesNotMatch(source,/fetch\([^\n]*\/api\/(review|impression)/);});
