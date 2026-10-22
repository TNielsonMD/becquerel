import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import ts from 'typescript';
import { collectInventory } from '../../scripts/migration-destinations';
test('Clinical UI, saved controls, Learn generation/readings and ranking functions retain pre-task source', () => {
  const baseline=JSON.parse(readFileSync('tests/migration/fixtures/supporting-frozen-functions.json','utf8'));
  const overrides=JSON.parse(readFileSync('docs/azure-migration/task4e5-privileged-fingerprints.json','utf8')).functionOverrides;
  assert.deepEqual(Object.keys(overrides).sort(),['ReadingRow','updateMapping']);
  const primary=JSON.parse(readFileSync('docs/azure-migration/task4g1-primary-fingerprints.json','utf8')).functionOverrides;
  assert.deepEqual(Object.keys(primary).sort(),['changeOptions','changeReport','clearSession','resetWorkspaceForModeChange','reviewReport','startNewReport']);
  for(const item of baseline.functions){const source=readFileSync(item.path,'utf8').replace('  const href = resourceLink(url, resource.source);\n','').replace('{href && <a className="secondary-button" href={href} target="_blank" rel="noopener noreferrer">Open article <ExternalLink size={14} /></a>}', '<a className="secondary-button" href={url} target="_blank" rel="noreferrer">Open article <ExternalLink size={14} /></a>').replace('radiographics.slice(0, 2).map((resource) => { const href = resourceLink(resource.url, resource.source); return href ? <a key={resource.id} href={href} target="_blank" rel="noopener noreferrer">{normalizeTechnicalNames(resource.title)}<ExternalLink size={12} /></a> : <span key={resource.id}>{normalizeTechnicalNames(resource.title)}</span>; })', 'radiographics.slice(0, 2).map((resource) => <a key={resource.id} href={resource.url} target="_blank" rel="noreferrer">{normalizeTechnicalNames(resource.title)}<ExternalLink size={12} /></a>)'),ast=ts.createSourceFile(item.path,source,ts.ScriptTarget.Latest,true,item.path.endsWith('tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);let found='';function visit(node:ts.Node){if(ts.isFunctionDeclaration(node)&&node.name?.text===item.name)found=node.getText(ast);ts.forEachChild(node,visit);}visit(ast);assert.ok(found,item.path+':'+item.name);if(item.removeOwnerBinding)found=found.replace('  const trackInteraction = useInteractionTracking();\n','');const approved=item.path==='components/LearnPane.tsx'?overrides[item.name]:item.path==='components/BecquerelApp.tsx'?primary[item.name]:undefined;if(approved)assert.equal(approved.previousSha256,item.sha256);assert.equal(createHash('sha256').update(found).digest('hex'),approved?.sha256??item.sha256,item.path+':'+item.name);}
});
test('No supporting relative calls, no beacon/proxy and no raw query/report logs were introduced', () => {
  const calls=collectInventory();for(const path of ['/api/feedback','/api/analytics/events','/api/radiographics/search'])assert.ok(!calls.some(call=>call.urls.includes(path)));
  const direct=calls.filter(call=>call.file==='lib/supporting/browser-transport.ts');assert.equal(direct.length,1);assert.match(direct[0].expression,/origin/);assert.doesNotMatch(direct[0].expression,/location|searchParams/);
  for(const path of ['lib/supporting/browser-transport.ts','lib/supporting/browser-hooks.tsx','lib/supporting/feedback-state.ts','lib/supporting/search-state.ts','backend/src/routes/supporting.ts','lib/member-analytics/client.ts'])assert.doesNotMatch(readFileSync(path,'utf8'),/console\.|sendBeacon|localStorage|sessionStorage|refresh_token|fetch\(["']\/api/);
  const app=readFileSync('components/BecquerelApp.tsx','utf8');assert.match(app,/setSecondLookFeedback\(\(current\) => \(\{ \.\.\.current, \[item.feedbackId\]: value \}\)\)/);assert.match(app,/void feedbackSender.vote/);assert.doesNotMatch(app,/await feedbackSender|fetch\(["']\/api\/feedback/);
});
