import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { resolve,dirname } from 'node:path';
import { createRequire } from 'node:module';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { buildCatalog } from '../../../lib/developer-database/catalog';
const require=createRequire(resolve('package.json')),Module=require('node:module');
function stub(name:string,exports:any){const id=require.resolve(name);require.cache[id]={id,filename:id,loaded:true,exports} as any;}
stub('next/link',{__esModule:true,default:({href,children,...props}:any)=><a href={href} {...props}>{children}</a>});
stub('next/navigation',{useRouter:()=>({push(){},refresh(){}}),usePathname:()=>'/developer/database/overview'});
const details={article:{title:'Synthetic article',journal:'Synthetic journal',authors:['Synthetic author'],publication_year:2026,volume:null,issue:null,pages:null,doi:null,abstract:'SYNTHETIC_ABSTRACT'},topic:{topicKey:'synthetic_topic',title:'Synthetic topic',associations:['Synthetic association'],imagingPearls:[],mimics:[],managementImplications:[],boardPearl:null}};
stub('./lib/developer-database/data.ts',{articleDetail:async()=>details.article,topicDetail:async()=>details.topic});
stub('./components/DatabaseEditForm.tsx',{DatabaseEditForm:(props:any)=><div data-form={JSON.stringify(props)}/>});
const source=execFileSync('git',['show','fba821640d1691c48aa25d1d703d6d532975e838:components/DeveloperDatabase.tsx'],{encoding:'utf8'}),file=resolve('components/DeveloperDatabase.tsx');
const legacy=new Module(file);legacy.filename=file;legacy.paths=Module._nodeModulePaths(dirname(file));legacy._compile(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,target:ts.ScriptTarget.ES2022},fileName:file}).outputText,file);
const Current=require('./components/DeveloperDatabase.tsx').DeveloperDatabase;
const d=buildCatalog({literature:[],secondLook:[{id:'synthetic-concept',concept_key:'synthetic_concept',display_name:'Synthetic concept',lifecycle_status:'candidate',updated_at:'2026-01-01'}],synonyms:[],aliases:[],mappings:[],articles:[{id:'synthetic-article',title:'Synthetic article',publication_year:2026,doi:null,pmid:null,has_abstract:true,needs_review:false}],relationships:[],taxonomy:[],taxonomyAliases:[],applicability:[],topics:[{topic_key:'synthetic_topic',title:'Synthetic topic',created_at:'2026-01-01',updated_at:'2026-01-01'}]});
async function main() {
let compared=0;
for(const section of ['overview','concepts','radiopaedia','radiographics','classifications','learn','references'])for(const query of [{},{q:'synthetic',page:'2'},{detail:section==='radiographics'?'synthetic-article':section==='learn'?'synthetic_topic':'synthetic-concept'}]){
 const props={section,d,query,canEditMappings:true};const old=renderToStaticMarkup(await legacy.exports.DeveloperDatabase(props)),current=renderToStaticMarkup(React.createElement(Current,{...props,details}));assert.doesNotMatch(current,/href="\/developer\/database\/[^"?]+\?/);const normalize=(html:string)=>html.replace('<div class="console-pagination"><button type="button" disabled="">Back in view</button><button type="button" disabled="">Forward in view</button></div>','').replaceAll('method="post"','method="get"').replace(/href="(\/developer\/database\/[^"?]+)\?[^"]*"/g,'href="$1"');assert.equal(normalize(current),normalize(old),section+' '+JSON.stringify(query));compared++;
}
console.log('Privileged developer presentation parity: '+compared+' exact rendered HTML comparisons.');

}
void main().catch(error=>{ console.error(error); process.exitCode=1; });
