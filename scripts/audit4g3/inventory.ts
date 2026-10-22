import ts from 'typescript';
import {readFileSync,readdirSync,writeFileSync,existsSync} from 'node:fs';
import {resolve,dirname,join,normalize} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
export const BASE='00344340863f0fac996dcd2ee23b4203abfd51f8';
export const out='docs/azure-migration/audit-4g3/';
const digest=(s:string|Buffer)=>createHash('sha256').update(s).digest('hex');
export function filesAt(path:string):string[]{return readdirSync(path,{withFileTypes:true}).flatMap(e=>e.isDirectory()?filesAt(join(path,e.name)):/\.(ts|tsx)$/.test(e.name)?[join(path,e.name)]:[]);}
export function analyze(source:string,file='fixture.ts',runtime='browser'){
 const ast=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,file.endsWith('tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS),issues:{kind:string;line:number}[]=[];
 function visit(n:ts.Node){const add=(kind:string)=>issues.push({kind,line:ast.getLineAndCharacterOfPosition(n.getStart(ast)).line+1});
  if(ts.isCallExpression(n)){
   const expression=n.expression.getText(ast),method=ts.isPropertyAccessExpression(n.expression)?n.expression.name.text:'';
   if(/(?:^|\.)fetch$|sendBeacon$|\.open$|\.request$/.test(expression)){
    const first=n.arguments[0];if(first&&ts.isStringLiteralLike(first)&&first.text.startsWith('/api/'))add('relative-api');else add('dynamic-or-external-transport');
   }
   if(runtime==='server'&&['from','rpc','insert','upsert','update','delete'].includes(method))add('server-database-effect');
   if(runtime==='server'&&/responses\.(create|parse)|embeddings\.create|getOpenAIClient/.test(expression))add('server-model-call');
   if(/^console\./.test(expression))add('logging-review');
   if(['push','replace','assign','set','append'].includes(method)&&n.arguments.some(a=>/report|question|context|topic|query/i.test(a.getText(ast))))add('url-context-review');
  }
  if(ts.isNewExpression(n)&&/WebSocket|EventSource|XMLHttpRequest/.test(n.expression.getText(ast)))add('alternate-transport');
  if(ts.isJsxAttribute(n)&&['href','action'].includes(n.name.getText(ast))&&n.initializer&&/\?|topic|query|report|context/.test(n.initializer.getText(ast)))add('navigation-context-review');
  if(ts.isStringLiteral(n)&&n.text==='use server')add('server-action');
  ts.forEachChild(n,visit);
 }visit(ast);return issues;
}
export function inventory(){
 const paths=[...['app','components','lib','backend/src'].flatMap(filesAt),'proxy.ts','next.config.ts'];
 const modules=paths.map(file=>{const source=readFileSync(file,'utf8'),ast=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,file.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);return{file,source,ast,client:/^\s*['"]use client['"]/.test(source),imports:[] as string[]};});
 const known=new Set(paths),database:any[]=[],environment:any[]=[],effects:any[]=[],routes:any[]=[];
 for(const m of modules){
  for(const n of m.ast.statements){if((ts.isImportDeclaration(n)||ts.isExportDeclaration(n))&&n.moduleSpecifier&&ts.isStringLiteral(n.moduleSpecifier)&&!(n as any).isTypeOnly){if(ts.isImportDeclaration(n)&&n.importClause?.isTypeOnly)continue;if(ts.isImportDeclaration(n)&&n.importClause?.namedBindings&&ts.isNamedImports(n.importClause.namedBindings)&&!n.importClause.name&&n.importClause.namedBindings.elements.every(e=>e.isTypeOnly))continue;const name=n.moduleSpecifier.text,stem=name.startsWith('@/')?name.slice(2):name.startsWith('.')?normalize(join(dirname(m.file),name)):'';const file=[stem+'.ts',stem+'.tsx',join(stem,'index.ts')].find(p=>known.has(p));if(file)m.imports.push(file);}}
  function parentFunction(n:ts.Node):string{for(let p=n.parent;p;p=p.parent){if((ts.isFunctionDeclaration(p)||ts.isMethodDeclaration(p))&&p.name)return p.name.getText(m.ast);if(ts.isVariableDeclaration(p)&&p.initializer&&(ts.isArrowFunction(p.initializer)||ts.isFunctionExpression(p.initializer)))return p.name.getText(m.ast);}return'<module>';}
  const line=(n:ts.Node)=>m.ast.getLineAndCharacterOfPosition(n.getStart(m.ast)).line+1;
  function visit(n:ts.Node){
   if(ts.isCallExpression(n)&&ts.isPropertyAccessExpression(n.expression)){
    const method=n.expression.name.text;
    if(['from','rpc'].includes(method)&&n.expression.expression.getText(m.ast)!=='Array'){
     let root:ts.Node=n;while(root.parent&&(ts.isPropertyAccessExpression(root.parent)||ts.isCallExpression(root.parent)))root=root.parent;
     const text=root.getText(m.ast),target=n.arguments[0],literal=target&&ts.isStringLiteralLike(target)?target.text:null;
     const write=/\.(insert|upsert|update|delete)\(/.test(text),selection=text.match(/\.select\(([\s\S]*?)\)/)?.[1];
     database.push({file:m.file,line:line(n),function:parentFunction(n),kind:method,target:literal??'<dynamic>',operation:method==='rpc'?'RPC-review':write?'write':'read',columns:selection?.slice(0,500)??null,classification:['allowed_users','profiles','user_preferences'].includes(literal??'')?'D account/preferences projection (inspect columns)':'B/C or mixed: clinical-derived/operational; inspect call path',scope:m.file.startsWith('backend/')?'independent':'shared-or-Next; see execution graph'});
    }
   }
   if(ts.isPropertyAccessExpression(n)&&ts.isPropertyAccessExpression(n.expression)&&n.expression.getText(m.ast)==='process.env')environment.push({name:n.name.text,file:m.file,line:line(n),public:n.name.text.startsWith('NEXT_PUBLIC_')});
   if(ts.isElementAccessExpression(n)&&n.expression.getText(m.ast)==='process.env')environment.push({name:n.argumentExpression&&ts.isStringLiteralLike(n.argumentExpression)?n.argumentExpression.text:'<dynamic-name>',file:m.file,line:line(n),public:false});
   if(ts.isCallExpression(n)&&/^(console\.|.*\.(setItem|getItem|removeItem)$)|\bafter$|setInterval$|setTimeout$/.test(n.expression.getText(m.ast)))effects.push({file:m.file,line:line(n),function:parentFunction(n),call:n.expression.getText(m.ast),argumentKinds:n.arguments.map(a=>ts.SyntaxKind[a.kind]),staticMessage:n.arguments[0]&&ts.isStringLiteralLike(n.arguments[0])?n.arguments[0].text:null});
   ts.forEachChild(n,visit);
  }visit(m.ast);
  if(m.file.startsWith('app/')&&/\/(route\.ts|page\.tsx|layout\.tsx|loading\.tsx|error\.tsx)$/.test(m.file))routes.push({file:m.file,line:1,path:m.file.replace(/^app/,'').replace(/\/(route\.ts|page\.tsx|layout\.tsx|loading\.tsx|error\.tsx)$/,'')||'/',entry:m.file.split('/').at(-1),methods:m.file.endsWith('route.ts')?m.ast.statements.flatMap(n=>ts.isFunctionDeclaration(n)?[n.name?.text]:ts.isVariableStatement(n)?n.declarationList.declarations.map(d=>d.name.getText(m.ast)):[]).filter(n=>n&&/^(GET|POST|PATCH|PUT|DELETE|OPTIONS|HEAD)$/.test(n)):['render'],client:m.client});
 }
 const map=new Map(modules.map(m=>[m.file,m]));
 function closure(file:string,stopAtClient:boolean,seen=new Set<string>()){if(seen.has(file))return seen;seen.add(file);const m=map.get(file);if(m&&!(stopAtClient&&m.client))for(const dep of m.imports)closure(dep,stopAtClient,seen);return seen;}
 const graph=routes.map(r=>({entry:r.file,serverImportClosure:[...closure(r.file,true)].sort(),clientBoundaries:[...closure(r.file,true)].filter(f=>map.get(f)?.client),note:'Import closure is potential dependency reachability, NOT evidence of executing every export. Executed calls/projections are independently tested.'}));
 const browserSet=new Set<string>();for(const m of modules.filter(m=>m.client))for(const f of closure(m.file,false))browserSet.add(f);
 const transports=modules.filter(m=>browserSet.has(m.file)).flatMap(m=>analyze(m.source,m.file,'browser').map(i=>({file:m.file,...i})));
 return{sourceRevision:BASE,sourceFiles:modules.length,routes,graph,database,environment,effects,browserModules:[...browserSet].sort(),browserSurfaces:transports,sourceHashes:Object.fromEntries(modules.map(m=>[m.file,digest(m.source)]))};
}
export function assertProductionUnchanged(){
 const paths=execFileSync('git',['ls-tree','-r','--name-only',BASE],{encoding:'utf8'}).trim().split('\n').filter(p=>/^(app\/|components\/|lib\/|backend\/|supabase\/)|^(proxy\.ts|next\.config\.ts|package(-lock)?\.json|tsconfig\.json)$/.test(p));
 for(const path of paths){const baseline=execFileSync('git',['show',`${BASE}:${path}`]);if(!existsSync(path)||digest(readFileSync(path))!==digest(baseline))throw Error('Unauthorized production drift: '+path);}
 const current=execFileSync('git',['ls-files','--cached','--others','--exclude-standard','-z','--','app','components','lib','backend','supabase'],{encoding:'utf8'}).split('\0').filter(Boolean);for(const file of current)if(!paths.includes(file))throw Error('Unreviewed production addition: '+file);
 return paths.length;
}
if(process.argv[1]&&resolve(process.argv[1])===resolve('scripts/audit4g3/inventory.ts')){
 const data=inventory();if(process.argv.includes('--write')){
  writeFileSync(out+'source-inventory.json',JSON.stringify(data,null,2)+'\n');
  console.log(JSON.stringify({sourceFiles:data.sourceFiles,NextEntries:data.routes.length,databaseSites:data.database.length,environmentSites:data.environment.length,browserModules:data.browserModules.length,browserSurfaces:data.browserSurfaces.length}));
 }else{assertProductionUnchanged();const old=JSON.parse(readFileSync(out+'source-inventory.json','utf8'));if(JSON.stringify(old)!==JSON.stringify(data))throw Error('Audit source inventory drift');console.log('Audit production source and inventory match.');}
}
