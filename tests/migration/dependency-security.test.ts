import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {dependencyPolicy}=require('../../scripts/migration-dependency-fingerprints.mjs');
const installed=(name:string)=>JSON.parse(readFileSync('node_modules/'+name+'/package.json','utf8')).version;
const baseline='6c6368fc820bf906dc22e28295fc2ad5e542f10d';
const original=(p:string)=>JSON.parse(execFileSync('git',['show',baseline+':'+p],{encoding:'utf8'}));
const manifest=JSON.parse(readFileSync('package.json','utf8')),lock=JSON.parse(readFileSync('package-lock.json','utf8'));
test('Security checkpoint pins patched installed and locked packages without overrides or unrelated dependency changes',()=>{
 assert.equal(manifest.dependencies.next,'16.4.1');assert.equal(installed('next'),'16.4.1');
 assert.equal(installed('source-map-js'),'1.2.2');assert.equal(installed('sharp'),'0.35.5');
 for(const name of ['next','source-map-js','sharp'])assert.equal(lock.packages['node_modules/'+name].version,installed(name));
 dependencyPolicy(manifest,lock,original('package.json'),original('package-lock.json'));
});
test('Dependency policy rejects React/OpenAI changes, arbitrary transitive upgrades, extra paths and altered metadata even during sealing',()=>{
 const m0=original('package.json'),l0=original('package-lock.json');
 for(const name of ['react','openai','@supabase/supabase-js']){const m=structuredClone(manifest);m.dependencies[name]='999.0.0';assert.throws(()=>dependencyPolicy(m,lock,m0,l0),/Unrelated/);}
 for(const name of ['react','openai','source-map-js','next']){const l=structuredClone(lock);l.packages['node_modules/'+name].version='999.0.0';assert.throws(()=>dependencyPolicy(manifest,l,m0,l0),/drift|metadata/);}
 const extra=structuredClone(lock);extra.packages['node_modules/unapproved']={version:'1.0.0'};assert.throws(()=>dependencyPolicy(manifest,extra,m0,l0),/paths/);
});
test('Original 2A.6 checker and all original integrity assertions remain executable at immutable checkpoint', {timeout:110000},()=>{
 const output=execFileSync(process.execPath,['scripts/task2a7-validation.mjs','--historical'],{encoding:'utf8',timeout:100000,maxBuffer:4*1024*1024});
 assert.match(output,/Task 2A.6 checkpoint: 534 baseline paths/);assert.match(output,/(?:# |ℹ )pass 3/);assert.match(output,/(?:# |ℹ )fail 0/);
});
test('Patched source-map-js handles a small bounded synthetic mapping',()=>{
 const {SourceMapGenerator,SourceMapConsumer}=require('source-map-js');const g=new SourceMapGenerator({file:'synthetic.js'});
 g.addMapping({generated:{line:1,column:0},original:{line:1,column:0},source:'synthetic.ts'});
 const c=new SourceMapConsumer(g.toJSON());assert.deepEqual(c.originalPositionFor({line:1,column:0}),{source:'synthetic.ts',line:1,column:0,name:null});
});
