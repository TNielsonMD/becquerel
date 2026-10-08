import test from 'node:test';
import assert from 'node:assert/strict';
import { applyReportEdit, editNeedsResolution, hasAdvisoryLanguage } from '../../lib/ui/report-application';
import type { ReportEdit } from '../../lib/types';
const report = 'FINDINGS: Small left pneumothorax. No pneumothorax.';
const edit: ReportEdit = { id:'test',section:'Findings',category:'contradiction',severity:'high',confidence:'definite',originalText:'Small left pneumothorax. No pneumothorax.',replacementText:'After image confirmation, retain either “Small left pneumothorax” or “No pneumothorax,” as appropriate.',why:'Conflicting statements.' };
test('unresolved contradiction cannot enter report through automatic application',()=>{
 assert.equal(editNeedsResolution(edit),true);
 assert.equal(applyReportEdit(report,edit),report);
 assert.equal(applyReportEdit(report,edit,edit.replacementText),report);
 assert.equal(applyReportEdit(report,edit,'Small left pneumothorax.'),'FINDINGS: Small left pneumothorax.');
});
test('safe corrections apply only to their exact source text, including removal',()=>{
 const safe = {...edit, category:'dictation_error' as const,replacementText:'Small left pneumothorax.'};
 assert.equal(applyReportEdit(report,safe),'FINDINGS: Small left pneumothorax.');
 assert.equal(applyReportEdit('Different report',safe),'Different report');
 assert.equal(applyReportEdit(report,{...safe,replacementText:''}),'FINDINGS: ');
});
test('uncertainty needs explicit wording, but ordinary clinical recommendations are not blanket-blocked',()=>{
 assert.equal(editNeedsResolution({...edit,category:'significant_clarity',confidence:'needs_image_confirmation',replacementText:'Possible contusion.'}),true);
 assert.equal(hasAdvisoryLanguage('[Confirm finding]'),true);
 assert.equal(hasAdvisoryLanguage('Remove the negative statement if images demonstrate a pneumothorax.'),true);
 assert.equal(hasAdvisoryLanguage('Please verify laterality.'),true);
 assert.equal(hasAdvisoryLanguage('[final finding here]'),true);
 assert.equal(hasAdvisoryLanguage('Recommend follow-up MRI if clinically indicated.'),false);
});
import { reviewStateFor } from '../../lib/ui/review-state';
test('empty, stale and failed reports cannot masquerade as successful review',()=>{
 assert.equal(reviewStateFor('', '', false, false, false),'awaiting');
 assert.equal(reviewStateFor('Synthetic draft','',false,false,false),'ready');
 assert.equal(reviewStateFor('Changed','Submitted',false,false,true),'changed');
 assert.equal(reviewStateFor('Submitted','Submitted',true,false,false),'reviewing');
 assert.equal(reviewStateFor('Submitted','Submitted',false,true,false),'failed');
 assert.equal(reviewStateFor('Submitted','Submitted',false,false,true),'complete');
});
import { createTransientMemory } from '../../lib/ui/transient-memory';
test('navigation memory is scoped to one user and provider instance, and clears on sign-out',()=>{
 const memory = createTransientMemory();
 memory.write('one','workspace',{report:'SYNTHETIC',review:'complete'});
 assert.deepEqual(memory.read('one','workspace'),{report:'SYNTHETIC',review:'complete'});
 assert.equal(createTransientMemory().read('one','workspace'),undefined);
 assert.equal(memory.read('two','workspace'),undefined);
 assert.equal(memory.read('one','workspace'),undefined);
 memory.write('one','workspace','draft'); memory.clear();
 assert.equal(memory.read('one','workspace'),undefined);
});
