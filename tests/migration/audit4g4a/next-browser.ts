import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { consoleFixture } from '../helpers/developer-analytics-harness';
import { filtersFrom } from '../../../lib/developer-console/metrics';
const require=createRequire(import.meta.url),marker='audit_case_alpha',id='00000000-0000-4000-8000-000000000001';
const topic={id:'topic',topicKey:marker,title:'Synthetic teaching topic',associations:[],imagingPearls:['Synthetic educational explanation'],mimics:[],managementImplications:[],boardPearl:null,references:[]};
const generic={title:topic.title,associations:[],imagingPearls:['Synthetic educational explanation'],mimics:[],managementImplications:[],boardPearl:'Synthetic pearl'};
const catalog={concepts:Array.from({length:55},(_,i)=>({id:i===0?id:`synthetic_${i}`,source:'literature',key:`synthetic_${i}`,name:`Synthetic concept ${i}`,type:'finding',status:'validated',description:'Synthetic description',aliases:[marker],updated:'2026-10-01',articles:[id],secondLook:[],mappingIds:[id],learnKeys:[marker],classificationIds:[id]})),mappings:[{id,canonical_topic:'Synthetic mapping',normalized_topic:marker,radiopaedia_slug:'synthetic',radiopaedia_url:'https://radiopaedia.org/articles/synthetic',status:'verified',verified_at:null,updated_at:'2026-10-01'}],articles:[{id,title:'Synthetic article',publication_year:2026,doi:null,pmid:null,hasAbstract:true,needs_review:false,conceptIds:[id],relationships:[{conceptId:id,importance:'primary',source:'curated'}]}],classifications:[{id,dimension:'modality',key:'ct',display_name:'Synthetic modality',status:'active',description:'Synthetic classification',modality_id:null,updated_at:'2026-10-01',aliases:[],conceptIds:[id]}],topics:[{key:marker,title:topic.title,source:'Generated',created:null,updated:null,content:null,mappingIds:[id],articleIds:[id],conceptIds:[id],durable:true}],orphanRelationships:0,duplicateAliases:0};
export async function runNextBrowser({port,cookie}:{port:number;cookie:string}){
 const {chromium}=require(process.env.BECQUEREL_BROWSER_TEST_MODULE||'playwright-core'),browser=await chromium.launch({executablePath:process.env.BECQUEREL_TEST_CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-background-networking','--disable-component-update']});
 const origin=`http://127.0.0.1:${port}`,context=await browser.newContext({serviceWorkers:'block'}),page=await context.newPage();page.setDefaultTimeout(10000);
 const storageWrites:boolean[]=[];await context.exposeBinding('__recordStorageWrite',(_source:any,value:boolean)=>storageWrites.push(value));
 const records:any[]=[],errors:string[]=[],unexpected:string[]=[],scenarios:string[]=[];let libraryKey=marker,legacy=false,status=200,hold=false,release:(()=>void)|undefined;
 const reqMap=new WeakMap<object,any>();
 context.on('response',async(r:any)=>{const entry=reqMap.get(r.request());if(!entry)return;entry.status=r.status();if(entry.runtime==='Next'&&/text\/html|text\/x-component/.test(r.headers()['content-type']??'')){try{entry.markerInResponse=/audit_case_(alpha|beta)/.test(await r.text());}catch{entry.canceled=true;}}});
 context.on('requestfailed',(r:any)=>{const entry=reqMap.get(r);if(entry)entry.canceled=true;});
 page.on('pageerror',(e:Error)=>errors.push(e.message));
 await context.addInitScript(()=>{const writes:any[]=[];(window as any).__privateWrites=writes;const original=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){writes.push({context:/audit_case_(alpha|beta)/.test(v)});void (window as any).__recordStorageWrite(/audit_case_(alpha|beta)/.test(v));return original.call(this,k,v);};});
 await context.addCookies([{name:cookie.split('=')[0],value:cookie.slice(cookie.indexOf('=')+1),url:origin}]);
 await context.route('**/*',async(route:any)=>{
  const req=route.request(),u=new URL(req.url()),body=req.postData()||'';
  const entry={origin:u.origin,path:u.pathname,queryKeys:[...u.searchParams.keys()],markerInURL:[req.url(),...u.searchParams.values()].some(v=>/audit_case_(alpha|beta)/.test(v)),markerInBody:/audit_case_(alpha|beta)/.test(body),markerInHeaders:Object.values(req.headers()).some(v=>/audit_case_(alpha|beta)/.test(String(v))),requestType:req.resourceType(),prefetch:!!req.headers()['next-router-prefetch'],runtime:u.origin===origin?'Next':u.origin==='https://backend.invalid'?'backend':'auth',status:null,legacy};
  reqMap.set(req,entry);records.push(entry);
  if(u.origin===origin){assert.ok(legacy||!entry.markerInURL&&!entry.markerInBody&&!entry.markerInHeaders,'Private context sent to Next');await route.continue();return;}
  if(u.origin==='https://audit.invalid'&&u.pathname==='/auth/v1/user'){await route.fulfill({json:{id,email:'synthetic@example.invalid',user_metadata:{},app_metadata:{}}});return;}
  if(u.origin!=='https://backend.invalid'){unexpected.push(u.origin+u.pathname);await route.abort();return;}
  assert.ok(req.headers().authorization?.startsWith('Bearer '));assert.equal(req.headers().cookie,undefined);
  if(hold){hold=false;await new Promise<void>(r=>{release=r;});}
  if(status!==200){if(status===0){await route.abort('connectionrefused');return;}await route.fulfill({status,json:{error:{message:'Synthetic failure'}}});return;}
  let reply:any;
  if(u.pathname==='/api/library')reply={topics:[{id,topic_key:libraryKey,title:topic.title,description:'Synthetic saved explanation',icon_key:null,source:'learn',saved_at:'2026-10-01'}],articles:[]};
  else if(u.pathname==='/api/saved-topics')reply={topicKeys:[marker],topics:[]};
  else if(u.pathname==='/api/saved-articles')reply={articleKeys:[]};
  else if(u.pathname==='/api/learn')reply={topics:[{...topic,topicKey:JSON.parse(body).topicKeys[0]}],cache:{hits:1,misses:0}};
  else if(u.pathname==='/api/review')reply={secondLook:[],edits:[],impression:['Synthetic impression'],learnTopics:[{topicKey:marker,title:topic.title}],studyTags:[]};
  else if(u.pathname==='/api/becqi'){await route.fulfill({contentType:'application/x-ndjson',body:JSON.stringify({type:'delta',text:'Synthetic answer'})+'\n'+JSON.stringify({type:'resources',sources:[],topics:[{topicKey:'audit_case_beta',title:'Synthetic recommendation'}],resources:[{type:'learn_topic',id:marker,title:'Synthetic card',matchedConcepts:[],canonicalConceptKeys:[],relevanceScore:1,saveable:true}]})+'\n'+JSON.stringify({type:'done'})+'\n'});return;}
  else if(u.pathname==='/api/analytics/events')reply={ok:true};
  else if(u.pathname==='/api/developer/database')reply={ok:true};
  else if(u.pathname==='/api/developer/database/catalog')reply={catalog,canEditMappings:true};
  else if(u.pathname==='/api/developer/database/article')reply={article:{...catalog.articles[0],abstract:'Synthetic abstract',rsna_url:'https://doi.org/synthetic'}};
  else if(u.pathname==='/api/developer/database/topic')reply={topic:generic};
  else if(u.pathname==='/api/developer/console'){const kind=u.searchParams.get('kind') as any,filters=filtersFrom(Object.fromEntries(u.searchParams),kind),data=consoleFixture();data.meta.member_pages=2;reply={data,filters};}
  else if(u.pathname==='/api/developer/second-look')reply={rows:[],taxonomy:{options:[],candidates:[]},coverageTarget:.5};
  else {unexpected.push(u.pathname);await route.abort();return;}
  try { await route.fulfill({json:reply}); } catch (error) { if (!req.failure()) throw error; }
 });
 const navigate=async(path:string)=>{await page.goto(origin+path);};
 const note=(name:string)=>scenarios.push(name);
 try{
  await navigate('/profile/library');await page.getByRole('link',{name:'Open topic',exact:true}).click();await page.getByText('Synthetic educational explanation',{exact:true}).first().waitFor();assert.equal(new URL(page.url()).search,'?tab=learn');note('Library → Learn actual Next client navigation and direct Learn load');
  await page.getByRole('link',{name:'Open topic',exact:true}).click();await page.getByText('Synthetic educational explanation',{exact:true}).first().waitFor();note('Learn → topic details, same-topic deduplication');
  await navigate('/revisions');
  const report=page.locator('textarea').first(), ask=page.getByRole('textbox',{name:'Ask Becqi',exact:true});await report.fill(marker+' SYNTHETIC FINDINGS: A lesion. IMPRESSION: A lesion.');
  await ask.fill('Synthetic teaching request');await page.getByRole('button',{name:'Send to Becqi',exact:true}).click();await page.getByText('Synthetic recommendation',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Minimize Becqi',exact:true}).click();await page.getByRole('button',{name:'Open Becqi',exact:true}).click();note('Becqi minimize/reopen preserves conversation');
  for(const title of ['Synthetic card','Synthetic recommendation']){
   await page.locator('.becqi-source').filter({has:page.getByText(title,{exact:true})}).getByRole('link',{name:'Open topic',exact:true}).click();await page.getByText('Synthetic educational explanation',{exact:true}).first().waitFor();
   await page.locator('nav.main-tabs').getByRole('button',{name:'Review',exact:true}).click();await page.getByRole('textbox',{name:'Ask Becqi',exact:true}).waitFor();assert.ok((await page.locator('textarea').first().inputValue()).includes(marker));await page.getByText('Synthetic answer',{exact:true}).first().waitFor();note(title+' opens correct topic, tabs preserve report and conversation');
  }
  await page.getByRole('link',{name:'Open Library',exact:true}).click();await page.waitForURL(origin+'/profile/library');await page.getByRole('link',{name:'Open topic',exact:true}).click();await page.getByText('Synthetic educational explanation',{exact:true}).first().waitFor();await page.locator('nav.main-tabs').getByRole('button',{name:'Review',exact:true}).click();assert.ok((await page.locator('textarea').first().inputValue()).includes(marker));await page.getByText('Synthetic answer',{exact:true}).first().waitFor();note('Revisions → Library → Learn preserves workspace across route unmount');
  // Clear the report while a different explicit Learn request is still waiting.
  await page.locator('nav.main-tabs').getByRole('button',{name:'Review',exact:true}).click();
  hold=true;const pendingLearn=page.waitForRequest((r:any)=>r.url()==='https://backend.invalid/api/learn');await page.locator('.becqi-source').filter({has:page.getByText('Synthetic recommendation',{exact:true})}).getByRole('link',{name:'Open topic',exact:true}).click();await pendingLearn;
  await page.locator('nav.main-tabs').getByRole('button',{name:'Review',exact:true}).click();await page.locator('textarea').first().fill('');await page.locator('textarea').first().fill('Synthetic Case B findings');(release as (()=>void)|undefined)?.();
  await page.locator('nav.main-tabs').getByRole('button',{name:'Learn',exact:true}).click();await page.waitForTimeout(50);assert.equal(await page.getByText('Synthetic educational explanation',{exact:true}).count(),0);note('New report/Case B invalidates old topic intent and pending Learn');
  // Feed synthetic cross-tab auth notifications through the real Supabase SDK subscription.
  await page.evaluate(()=>{const channel=new BroadcastChannel('sb-audit-auth-token');channel.postMessage({event:'SIGNED_IN',session:{user:{id:'00000000-0000-4000-8000-000000000002'}}});channel.close();});
  await page.getByRole('alert').filter({hasText:/Sign in/}).first().waitFor();note('Learn account-switch invalidates old owner');
  await navigate('/developer/database/concepts');await page.locator('[name=q]').fill(marker);await page.locator('select[name=filter]').selectOption('source-literature');await page.getByRole('button',{name:'Search',exact:true}).click();await page.getByText('55 results · Page 1 of 3',{exact:true}).waitFor();assert.equal(new URL(page.url()).search,'');note('Concept search stays in browser memory');
  await page.getByRole('link',{name:'Next →',exact:true}).click();await page.getByRole('button',{name:'Back in view'}).click();note('Catalog pagination and local history');
  await page.getByRole('link',{name:'Synthetic concept 0',exact:true}).first().click();await page.getByRole('heading',{name:'Synthetic concept 0',exact:true}).waitFor();note('Concept detail selection');
  const catalogCount=records.filter(r=>r.path==='/api/developer/database/catalog').length;await page.getByRole('button',{name:'Save details',exact:true}).click();await page.getByText('Saved.',{exact:true}).waitFor();assert.ok(records.filter(r=>r.path==='/api/developer/database/catalog').length>catalogCount);note('Permission-dependent concept edit refreshes catalog directly');
  // Follow the actual related-entity links, carrying only a static section path.
  for(const [path,label,heading]of [['/developer/database/radiopaedia','Synthetic mapping','Radiopaedia mapping'],['/developer/database/radiographics','Synthetic article','Synthetic article'],['/developer/database/learn',topic.title,topic.title]]){
   await page.locator('a[href="/developer/database/concepts"]').first().click();await page.waitForURL(origin+'/developer/database/concepts');await page.getByRole('heading',{name:'Synthetic concept 0',exact:true}).waitFor();
   await page.locator(`a[href="${path}"]`).filter({hasText:label}).first().click();await page.waitForURL(origin+path);await page.getByRole('heading',{name:heading,exact:true}).waitFor();note('Cross-section and detail '+path.split('/').at(-1));
  }
  await page.goBack();await page.goForward();note('Browser back/forward uses safe section URLs');
  await page.locator('nav a[href="/developer/database/classifications"]').click();await page.waitForURL(origin+'/developer/database/classifications');await page.getByRole('link',{name:'Synthetic modality',exact:true}).click();await page.getByRole('heading',{name:'Synthetic modality',exact:true}).waitFor();await page.getByRole('navigation',{name:'Classification dimensions'}).getByRole('link',{name:'Body Region',exact:true}).click();await page.getByText('No classifications match this search.',{exact:true}).waitFor();await page.getByRole('button',{name:'Back in view',exact:true}).click();await page.getByRole('heading',{name:'Synthetic modality',exact:true}).waitFor();note('Classification dimension/detail and local history');
  await page.locator('nav a[href="/developer/database/second-look"]').click();await page.waitForURL(origin+'/developer/database/second-look');await page.getByText('No unresolved taxonomy values.',{exact:true}).waitFor();note('Second Look corpus page remains browser-direct');
  for(const section of ['overview','references']){await page.locator(`nav a[href="/developer/database/${section}"]`).click();await page.waitForURL(origin+'/developer/database/'+section);await page.locator('main.database-page').waitFor();}note('Overview and references section navigation');
  for(const kind of ['analytics','costs','system']){
   await navigate('/developer/'+kind);await page.getByRole('button',{name:'Apply filters',exact:true}).waitFor();await page.locator('select[name=range]').selectOption(kind==='system'?'24h':'90');if(kind!=='system')await page.locator('[name=grain]').first().selectOption('weekly');await page.locator('[name=workflow]').selectOption('learn');if(kind==='analytics')await page.locator('[name=scope]').selectOption('all');await page.getByRole('button',{name:'Apply filters',exact:true}).click();await page.getByRole('button',{name:'Apply filters',exact:true}).waitFor();assert.equal(new URL(page.url()).search,'');
   if(kind==='costs'){await page.locator('[name=sort]').selectOption('reviews');await page.getByRole('button',{name:'Sort users',exact:true}).click();await page.getByRole('link',{name:'Next →',exact:true}).click();await page.getByRole('link',{name:'← Previous',exact:true}).waitFor();}
   await page.getByRole('button',{name:'Refresh analytics',exact:true}).click();await page.getByRole('button',{name:'Apply filters',exact:true}).waitFor();note(kind+' filters, sorting/pagination where present, explicit refresh');
  }
  // A full refresh discards private filters. Arbitrary old URL receipt is explicitly classified.
  await page.reload();await page.getByRole('button',{name:'Apply filters'}).waitFor();assert.equal(await page.locator('[name=workflow]').inputValue(),'all');note('Reload discards private selections');
  await navigate('/developer/analytics');await page.getByRole('button',{name:'Apply filters',exact:true}).waitFor();release=undefined;hold=true;const pendingConsole=page.waitForRequest((r:any)=>r.url().includes('/api/developer/console?')&&r.url().includes('range=90'));await page.locator('select[name=range]').selectOption('90');await page.getByRole('button',{name:'Apply filters',exact:true}).click();await pendingConsole;
  await page.locator('nav a[href="/developer/costs"]').click();await page.waitForURL(origin+'/developer/costs');await page.getByRole('button',{name:'Apply filters',exact:true}).waitFor();(release as (()=>void)|undefined)?.();await page.getByRole('heading',{name:'Costs',exact:true}).waitFor();note('Canceled obsolete analytics request cannot overwrite destination');
  for(const code of [0,401,403,503]){status=code;await navigate('/developer/analytics');await page.getByRole('alert').filter({hasText:/unavailable/}).first().waitFor();note('Backend failure '+code+' has no Vercel fallback');}status=200;
  await navigate('/developer/analytics');await page.getByRole('button',{name:'Apply filters',exact:true}).waitFor();await page.evaluate(()=>{const channel=new BroadcastChannel('sb-audit-auth-token');channel.postMessage({event:'SIGNED_OUT',session:null});channel.close();});await page.getByRole('alert').filter({hasText:/Sign in/}).first().waitFor();note('Developer signout invalidates private filters');
  await navigate('/developer/costs');await page.getByRole('button',{name:'Apply filters',exact:true}).waitFor();await page.evaluate(()=>{const channel=new BroadcastChannel('sb-audit-auth-token');channel.postMessage({event:'SIGNED_IN',session:{user:{id:'00000000-0000-4000-8000-000000000002'}}});channel.close();});await page.getByRole('alert').filter({hasText:/Sign in/}).first().waitFor();note('Developer account switch rejects previous owner');
  await navigate('/profile/library');await page.getByRole('link',{name:'Open topic',exact:true}).click();await page.getByText('Synthetic educational explanation',{exact:true}).first().waitFor();const beforeReload=records.filter(r=>r.path==='/api/learn').length;await page.reload();await page.locator('nav.main-tabs').getByRole('button',{name:'Learn',exact:true}).waitFor();assert.equal(await page.getByText('Synthetic educational explanation',{exact:true}).count(),0);assert.equal(records.filter(r=>r.path==='/api/learn').length,beforeReload);note('Reload drops transient Learn selection without generation');
  await page.evaluate(()=>{const channel=new BroadcastChannel('sb-audit-auth-token');channel.postMessage({event:'SIGNED_OUT',session:null});channel.close();});await page.getByRole('alert').filter({hasText:/Sign in/}).first().waitFor();note('Learn signout clears the owner and selection');
  for(const key of ['bad%2Ftopic','x'.repeat(121),'<script>']){libraryKey=key;await navigate('/profile/library');await page.getByRole('link',{name:'Open topic',exact:true}).click();assert.equal(new URL(page.url()).pathname,'/profile/library');}libraryKey=marker;note('Malformed and oversized topic intents never navigate or generate');
  legacy=true;await navigate('/revisions?tab=learn&topic='+marker);await page.getByText('Synthetic educational explanation',{exact:true}).first().waitFor();note('Explicit legacy Learn URL remains supported with acknowledged initial receipt');
  const adversarial=['q='+marker,'q='+marker+'&q=other&unknown='+marker,'q='+encodeURIComponent(marker+' 漢字 <script>'),'detail=%ZZ'+marker,'unknown='+marker+'x'.repeat(4096)];
  for(const query of adversarial){legacy=true;await navigate('/developer/database/learn?'+query);await page.getByRole('button',{name:'Search',exact:true}).waitFor();assert.equal(await page.locator('[name=q]').inputValue(),'');await page.waitForTimeout(50);}
  legacy=true;await navigate('/developer/database/learn');await page.getByRole('button',{name:'Search',exact:true}).waitFor();legacy=false;
  note('Legacy unknown/repeated/Unicode/encoded/malformed/oversized queries ignored by private view');
  assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);assert.ok(!storageWrites.some(Boolean));assert.ok(!(await page.evaluate(()=>(window as any).__privateWrites)).some((v:any)=>v.context));
  assert.ok(records.some(r=>r.runtime==='Next'&&r.requestType==='fetch'),'Actual framework Flight traffic required');assert.ok(records.some(r=>r.runtime==='Next'&&r.prefetch),'Actual Next prefetch traffic required');
  await page.waitForTimeout(100);
  assert.ok(records.filter(r=>r.runtime==='Next'&&!r.legacy).every(r=>!r.markerInURL&&!r.markerInBody&&!r.markerInHeaders&&!r.markerInResponse));
  writeFileSync('docs/azure-migration/audit-4g4a/browser-network-evidence.json',JSON.stringify({evidence:'Actual Chrome + production Next; controlled direct backend and auth fixtures',scenarios,records,unexpected:0,pageErrors:0,sensitiveStorageWrites:0},null,2)+'\n');
 }catch(error){throw new Error(JSON.stringify({scenarios,errors,unexpected,alerts:await page.getByRole('alert').allTextContents(),paths:records.slice(-15).map(r=>({path:r.path,status:r.status,runtime:r.runtime}))}),{cause:error});}finally{(release as (()=>void)|undefined)?.();await context.close();await browser.close();}
}
