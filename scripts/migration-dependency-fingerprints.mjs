import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
export const base='6c6368fc820bf906dc22e28295fc2ad5e542f10d';
export const approved=[
 "tests/migration/dependency/next-actions.mjs",
 "package.json",
 "package-lock.json",
 "scripts/migration-dependency-fingerprints.mjs",
 "scripts/task2a7-validation.mjs",
 "tests/migration/dependency-security.test.ts",
 "tests/migration/primary-stream-integrity.test.ts",
 "tests/migration/boundary-guard.test.ts",
 "tests/migration/boundary-audit.test.ts",
 "tests/migration/security-hardening.test.ts",
 "tests/migration/cutover-readiness.test.ts"
].sort();
const hash=x=>createHash('sha256').update(x).digest('hex');
const blob=x=>createHash('sha1').update('blob '+x.length+'\0').update(x).digest('hex');
export function compareDependencies(expected,delta,current){
 if(JSON.stringify(Object.keys(delta).sort())!==JSON.stringify(approved))throw Error('Unapproved dependency delta.');
 const target={...expected,...delta};return [...new Set([...Object.keys(target),...Object.keys(current)])].filter(p=>target[p]!==current[p]).sort();
}

export function dependencyPolicy(manifest,lock,originalManifest,originalLock){
 const wanted=structuredClone(originalManifest);wanted.dependencies.next='16.4.1';
 if(JSON.stringify(manifest)!==JSON.stringify(wanted))throw Error('Unrelated manifest drift.');
 const permitted=["", "node_modules/@next/env", "node_modules/@next/swc-darwin-arm64", "node_modules/@next/swc-darwin-x64", "node_modules/@next/swc-linux-arm64-gnu", "node_modules/@next/swc-linux-arm64-musl", "node_modules/@next/swc-linux-x64-gnu", "node_modules/@next/swc-linux-x64-musl", "node_modules/@next/swc-win32-arm64-msvc", "node_modules/@next/swc-win32-x64-msvc", "node_modules/next", "node_modules/source-map-js"];
 if(JSON.stringify(Object.keys(lock.packages).sort())!==JSON.stringify(Object.keys(originalLock.packages).sort()))throw Error('Dependency graph paths changed.');
 for(const [p,v]of Object.entries(originalLock.packages)){
  const next=lock.packages[p];
  if(!permitted.includes(p)){if(JSON.stringify(v)!==JSON.stringify(next))throw Error('Unrelated dependency drift: '+p);continue;}
  const expected=structuredClone(v);
  if(p==='')expected.dependencies.next='16.4.1';
  else{
   expected.version=p==='node_modules/source-map-js'?'1.2.2':'16.4.1';
   expected.resolved=v.resolved.replace(v.version,expected.version);
   expected.integrity=next.integrity;
   if(!/^sha512-[A-Za-z0-9+/]+=*$/.test(next.integrity))throw Error('Invalid npm integrity.');
   if(p==='node_modules/next'){
    expected.dependencies['@next/env']='16.4.1';
    for(const k of Object.keys(expected.optionalDependencies))if(k.startsWith('@next/swc-'))expected.optionalDependencies[k]='16.4.1';
    expected.optionalDependencies.sharp='^0.35.5';
   }
  }
  if(JSON.stringify(expected)!==JSON.stringify(next))throw Error('Unreviewed package metadata: '+p);
 }
 const expectedLock=structuredClone(originalLock);expectedLock.packages=lock.packages;
 if(JSON.stringify(expectedLock)!==JSON.stringify(lock))throw Error('Lock metadata drift.');
}

export function check(){
 dependencyPolicy(JSON.parse(readFileSync('package.json')),JSON.parse(readFileSync('package-lock.json')),JSON.parse(execFileSync('git',['show',base+':package.json'])),JSON.parse(execFileSync('git',['show',base+':package-lock.json'])));
 const tree=execFileSync('git',['ls-tree','-r',base],{encoding:'utf8'}).trim().split('\n').map(line=>{const [meta,path]=line.split('\t');return[path,meta.split(' ')[2]];});
 const expected=Object.fromEntries(tree.filter(([p])=>!p.startsWith('docs/')));
 const paths=execFileSync('git',['ls-files','--cached','--others','--exclude-standard','-z'],{encoding:'utf8'}).split('\0').filter(p=>p&&!p.startsWith('docs/'));
 const current=Object.fromEntries(paths.map(p=>[p,blob(readFileSync(p))]));
 // All historical documentation/evidence/manifests are immutable, including 4G.4C.
 for(const [path,id]of tree.filter(([p])=>p.startsWith('docs/')))if(blob(readFileSync(path))!==id)throw Error('Historical document changed: '+path);
 const manifest='docs/azure-migration/task2a7-dependency-fingerprints.json';
 if(process.argv.includes('--seal')){
  const delta=Object.fromEntries(approved.map(p=>[p,current[p]]));
  const drift=compareDependencies(expected,delta,current);if(drift.length)throw Error('Unapproved source: '+drift.join(','));
  writeFileSync(manifest,JSON.stringify({base,files:Object.fromEntries(approved.map(p=>[p,hash(readFileSync(p))]))},null,2)+'\n');
 }
 const saved=JSON.parse(readFileSync(manifest));if(saved.base!==base)throw Error('Changed baseline.');
 for(const [p,h]of Object.entries(saved.files))if(hash(readFileSync(p))!==h)throw Error('Approved file drift: '+p);
 const delta=Object.fromEntries(Object.keys(saved.files).map(p=>[p,current[p]]));
 const drift=compareDependencies(expected,delta,current);if(drift.length)throw Error('Dependency drift: '+drift.join(','));
 console.log(`Task 2A.7 checkpoint: ${Object.keys(expected).length} baseline paths; ${approved.length} exact dependency/test/tool paths; ALL historical documents/manifests preserved.`);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)check();
