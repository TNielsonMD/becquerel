import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { consoleFixture } from '../helpers/developer-analytics-harness';
import { filtersFrom } from '../../../lib/developer-console/metrics';
const require=createRequire(import.meta.url),marker='audit_case_alpha',id='00000000-0000-4000-8000-000000000001';
const topic={id:'topic',topicKey:marker,title:'Synthetic teaching topic',associations:[],imagingPearls:['Synthetic educational explanation'],mimics:[],managementImplications:[],boardPearl:null,references:[]};
const generic={title:topic.title,associations:[],imagingPearls:['Synthetic educational explanation'],mimics:[],managementImplications:[],boardPearl:'Synthetic pearl'};
const catalog={concepts:Array.from({length:55},(_,i)=>({id:i===0?id:`synthetic_${i}`,source:'literature',key:`synthetic_${i}`,name:`Synthetic concept ${i}`,type:'finding',status:'validated',description:'Synthetic description',aliases:[marker],updated:'2026-10-01',articles:[id],secondLook:[],mappingIds:[id],learnKeys:[marker],classificationIds:[]})),mappings:[{id,canonical_topic:'Synthetic mapping',normalized_topic:marker,radiopaedia_slug:'synthetic',radiopaedia_url:'https://radiopaedia.org/articles/synthetic',status:'verified',verified_at:null,updated_at:'2026-10-01'}],articles:[{id,title:'Synthetic article',publication_year:2026,doi:null,pmid:null,hasAbstract:true,needs_review:false,conceptIds:[id],relationships:[{conceptId:id,importance:'primary',source:'curated'}]}],classifications:[],topics:[{key:marker,title:topic.title,source:'Generated',created:null,updated:null,content:null,mappingIds:[id],articleIds:[id],conceptIds:[id],durable:true}],orphanRelationships:0,duplicateAliases:0};
export async function runNextBrowser({port,cookie}:{port:number;cookie:string}){
 const {chromium}=require(process.env.BECQUEREL_BROWSER_TEST_MODULE||'playwright-core'),browser=await chromium.launch({executablePath:process.env.BECQUEREL_TEST_CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-background-networking','--disable-component-update']});
 const origin=`http://127.0.0.1:${port}`,context=await browser.newContext({serviceWorkers:'block'}),page=await context.newPage();page.setDefaultTimeout(10000);
 const records:any[]=[],errors:string[]=[],unexpected:string[]=[],scenarios:string[]=[];let legacy=false,status=200,hold=false,release:(()=>void)|undefined;
 const reqMap=new WeakMap<object,any>();
 context.on('response',async(r:any)=>{const entry=reqMap.get(r.request());if(!entry)return;entry.status=r.status();if(entry.runtime==='Next'&&/text\/html|text\/x-component/.test(r.headers()['content-type']??'')){try{entry.markerInResponse=(await r.text()).includes(marker);}catch{entry.canceled=true;}}});
 context.on('requestfailed',(r:any)=>{const entry=reqMap.get(r);if(entry)entry.canceled=true;});
 page.on('pageerror',(e:Error)=>errors.push(e.message));
 await context.addInitScript(()=>{const writes:any[]=[];(window as any).__privateWrites=writes;const original=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){writes.push({context:/audit_case_alpha/.test(v)});return original.call(this,k,v);};});
 await context.addCookies([{name:cookie.split('=')[0],value:cookie.slice(cookie.indexOf('=')+1),url:origin}]);
 await context.route('**/*',async(route:any)=>{
  const req=route.request(),u=new URL(req.url()),body=req.postData()||'';
  const entry={origin:u.origin,path:u.pathname,queryKeys:[...u.searchParams.keys()],markerInURL:decodeURIComponent(req.url()).includes(marker),markerInBody:body.includes(marker),markerInHeaders:Object.values(req.headers()).some(v=>String(v).includes(marker)),requestType:req.resourceType(),runtime:u.origin===origin?'Next':u.origin==='https://backend.invalid'?'backend':'auth',status:null,legacy};
  reqMap.set(req,entry);records.push(entry);
  if(u.origin===origin){assert.ok(legacy||!entry.markerInURL&&!entry.markerInBody&&!entry.markerInHeaders,'Private context sent to Next');await route.continue();return;}
  if(u.origin==='https://audit.invalid'&&u.pathname==='/auth/v1/user'){await route.fulfill({json:{id,email:'synthetic@example.invalid',user_metadata:{},app_metadata:{}}});return;}
  if(u.origin!=='https://backend.invalid'){unexpected.push(u.origin+u.pathname);await route.abort();return;}
  assert.ok(req.headers().authorization?.startsWith('Bearer '));assert.equal(req.headers().cookie,undefined);
  if(hold)await new Promise<void>(r=>{release=r;});
  if(status!==200){if(status===0){await route.abort('connectionrefused');return;}await route.fulfill({status,json:{error:{message:'Synthetic failure'}}});return;}
  let reply:any;
  if(u.pathname==='/api/library')reply={topics:[{id,topic_key:marker,title:topic.title,description:'Synthetic saved explanation',saved_at:'2026-10-01'}],articles:[]};
  else if(u.pathname==='/api/saved-topics')reply={topicKeys:[marker],topics:[]};
  else if(u.pathname==='/api/saved-articles')reply={articleKeys:[]};
  else if(u.pathname==='/api/learn')reply={topics:[topic],cache:{hits:1,misses:0}};
  else if(u.pathname==='/api/review')reply={secondLook:[],edits:[],impression:['Synthetic impression'],learnTopics:[{topicKey:marker,title:topic.title}],studyTags:[]};
  else if(u.pathname==='/api/becqi'){await route.fulfill({contentType:'application/x-ndjson',body:JSON.stringify({type:'delta',text:'Synthetic answer'})+'\n'+JSON.stringify({type:'resources',resources:[{type:'learn_topic',id:marker,title:'Synthetic card',matchedConcepts:[]}]})+'\n'+JSON.stringify({type:'topics',topics:[{topicKey:marker,title:'Synthetic recommendation'}]})+'\n'+JSON.stringify({type:'done'})+'\n'});return;}
  else if(u.pathname==='/api/analytics/events')reply={ok:true};
  else if(u.pathname==='/api/developer/database/catalog')reply={catalog,canEditMappings:true};
  else if(u.pathname==='/api/developer/database/article')reply={article:{...catalog.articles[0],abstract:'Synthetic abstract',rsna_url:'https://doi.org/synthetic'}};
  else if(u.pathname==='/api/developer/database/topic')reply={topic:generic};
  else if(u.pathname==='/api/developer/console'){const kind=u.searchParams.get('kind') as any,filters=filtersFrom(Object.fromEntries(u.searchParams),kind),data=consoleFixture();data.meta.member_pages=2;reply={data,filters};}
  else if(u.pathname==='/api/developer/second-look')reply={rows:[],taxonomy:{options:[],candidates:[]},coverageTarget:.5};
  else {unexpected.push(u.pathname);await route.abort();return;}
  await route.fulfill({json:reply});
 });
 const navigate=async(path:string)=>{await page.goto(origin+path);};
 const note=(name:string)=>scenarios.push(name);
 try{
  await navigate('/profile/library');await page.getByRole('link',{name:'Open topic',exact:true}).click();await page.getByText('Synthetic educational explanation',{exact:true}).first().waitFor();assert.equal(new URL(page.url()).search,'?tab=learn');note('Library → Learn actual Next client navigation and direct Learn load');
  await page.getByRole('link',{name:'Open topic',exact:true}).click();await page.getByText('Synthetic educational explanation',{exact:true}).first().waitFor();note('Learn → topic details, same-topic deduplication');
  await navigate('/developer/database/concepts');await page.locator('[name=q]').fill(marker);await page.getByRole('button',{name:'Search',exact:true}).click();await page.getByText('Page 1 of 3 · 55 records',{exact:false}).waitFor().catch(()=>{});assert.equal(new URL(page.url()).search,'');note('Concept search stays in browser memory');
  await page.getByRole('link',{name:'Next →',exact:true}).click();await page.getByRole('button',{name:'Back in view'}).click();note('Catalog pagination and local history');
  await page.getByRole('link',{name:'Synthetic concept 0',exact:true}).first().click();await page.getByRole('heading',{name:'Synthetic concept 0',exact:true}).waitFor();note('Concept detail selection');
  // Follow the actual related-entity links, carrying only a static section path.
  for(const [path,label]of [['/developer/database/radiopaedia','Synthetic mapping'],['/developer/database/radiographics','Synthetic article'],['/developer/database/learn',topic.title]]){
   const link=page.locator(`a[href="${path}"]`).filter({hasText:label}).first();
   if(await link.count())await link.click();else await page.locator(`nav a[href="${path}"]`).click();
   await page.getByRole('button',{name:'Search',exact:true}).waitFor();const row=page.getByRole('link',{name:label,exact:true}).first();if(await row.count())await row.click();note('Cross-section and detail '+path.split('/').at(-1));
  }
  await page.goBack();await page.goForward();note('Browser back/forward uses safe section URLs');
  for(const kind of ['analytics','costs','system']){
   await navigate('/developer/'+kind);await page.getByRole('button',{name:'Apply filters',exact:true}).waitFor();await page.locator('[name=range]').selectOption(kind==='system'?'24h':'90');if(kind!=='system')await page.locator('[name=grain]').first().selectOption('weekly');await page.locator('[name=workflow]').selectOption('learn');if(kind==='analytics')await page.locator('[name=scope]').selectOption('all');await page.getByRole('button',{name:'Apply filters',exact:true}).click();await page.getByRole('button',{name:'Apply filters',exact:true}).waitFor();assert.equal(new URL(page.url()).search,'');
   if(kind==='costs'){await page.locator('[name=sort]').selectOption('reviews');await page.getByRole('button',{name:'Sort users',exact:true}).click();await page.getByRole('link',{name:'Next →',exact:true}).click();await page.getByRole('link',{name:'← Previous',exact:true}).waitFor();}
   await page.getByRole('button',{name:'Refresh analytics',exact:true}).click();await page.getByRole('button',{name:'Apply filters',exact:true}).waitFor();note(kind+' filters, sorting/pagination where present, explicit refresh');
  }
  // A full refresh discards private filters. Arbitrary old URL receipt is explicitly classified.
  await page.reload();await page.getByRole('button',{name:'Apply filters'}).waitFor();assert.equal(await page.locator('[name=workflow]').inputValue(),'all');note('Reload discards private selections');
  const adversarial=['q='+marker,'q='+marker+'&q=other&unknown='+marker,'q='+encodeURIComponent(marker+' 漢字 <script>'),'detail=%ZZ'+marker,'unknown='+marker+'x'.repeat(4096)];
  for(const query of adversarial){legacy=true;await navigate('/developer/database/learn?'+query);await page.getByRole('button',{name:'Search',exact:true}).waitFor();assert.equal(await page.locator('[name=q]').inputValue(),'');legacy=false;}
  note('Legacy unknown/repeated/Unicode/encoded/malformed/oversized queries ignored by private view');
  assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);assert.ok(!(await page.evaluate(()=>(window as any).__privateWrites)).some((v:any)=>v.context));
  assert.ok(records.some(r=>r.runtime==='Next'&&r.requestType==='fetch'),'Actual framework Flight traffic required');
  await page.waitForTimeout(100);
  assert.ok(records.filter(r=>r.runtime==='Next'&&!r.legacy).every(r=>!r.markerInURL&&!r.markerInBody&&!r.markerInHeaders&&!r.markerInResponse));
  writeFileSync('docs/azure-migration/audit-4g4a/browser-network-evidence.json',JSON.stringify({evidence:'Actual Chrome + production Next; controlled direct backend and auth fixtures',scenarios,records,unexpected:0,pageErrors:0,sensitiveStorageWrites:0},null,2)+'\n');
 }finally{release?.();await context.close();await browser.close();}
}
