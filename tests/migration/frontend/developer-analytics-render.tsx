import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createRequire} from 'node:module';
import {resolve,dirname} from 'node:path';
import {execFileSync} from 'node:child_process';
import ts from 'typescript';
import assert from 'node:assert/strict';
import {consoleFixture} from '../helpers/developer-analytics-harness';
const require=createRequire(resolve('package.json')),Module=require('node:module');
function stub(name:string,value:any){const id=require.resolve(name);require.cache[id]={id,filename:id,loaded:true,exports:value} as any;}
stub('next/link',{__esModule:true,default:({href,children,...props}:any)=><a href={href} {...props}>{children}</a>});
stub('next/navigation',{useRouter:()=>({refresh(){},push(){}})});
stub('./lib/developer-database/browser-session.tsx',{usePrivilegedSession:()=>({blocked:false}),useOptionalPrivilegedSession:()=>null});
const data=consoleFixture(),filters={scope:'all',range:'30',grain:'daily',page:1,sort:'month',workflow:'all'};
const member={id:'00000000-0000-4000-8000-000000000001',email:'synthetic@example.invalid',firstName:'Synthetic',lastName:'Member',isActive:true,isDeveloper:false,createdAt:data.meta.now,userId:'u1',displayName:'Synthetic Member',accountCreatedAt:data.meta.now,lastSignIn:null,firstSignIn:null,preferences:null};
const analytics={members:[member],requests:[],usage:[],interactions:[],exposures:[],feedback:[],topics:[],articles:[],concepts:[],trackingSince:data.meta.now,warnings:[],now:data.meta.now};
let count=0;
for(const [name,exported,props]of [['DeveloperAnalytics','DeveloperAnalytics',{data,filters}],['DeveloperCosts','DeveloperCosts',{data,filters}],['DeveloperSystem','DeveloperSystem',{data,filters,deployment:{environment:'test',commit:null}}],['MemberAnalytics','MemberAnalytics',{data:analytics,member}],['MemberAnalyticsList','MemberAnalyticsList',{data:analytics}]] as const){const file=resolve('components/'+name+'.tsx'),source=execFileSync('git',['show','c9a758d2bd9b195def9492736844b8db9263074f:components/'+name+'.tsx'],{encoding:'utf8'}),legacy=new Module(file);legacy.filename=file;legacy.paths=Module._nodeModulePaths(dirname(file));legacy._compile(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,target:ts.ScriptTarget.ES2022},fileName:file}).outputText,file);const current=require(file)[exported];assert.equal(renderToStaticMarkup(React.createElement(current,props as any)).replaceAll('method="post"','method="get"'),renderToStaticMarkup(React.createElement(legacy.exports[exported],props as any)).replaceAll('method="post"','method="get"'));count++;}
console.log(count+' exact analytics HTML comparisons');
