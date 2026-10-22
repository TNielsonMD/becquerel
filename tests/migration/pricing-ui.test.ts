import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
const require=createRequire(import.meta.url);
// Explicit tool location permits the desktop's bundled Playwright without a lockfile change.
const {chromium}=require(process.env.BECQUEREL_BROWSER_TEST_MODULE||'playwright-core');
const chrome=process.env.BECQUEREL_TEST_CHROME||['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync);
const data={members:[],requests:[],usage:[],interactions:[],exposures:[],feedback:[],topics:[],articles:[],concepts:[],trackingSince:null,warnings:[],now:'2026-10-21T00:00:00Z'};
let bundle:Promise<string>;
function source(){return bundle??=build({entryPoints:['tests/migration/browser/pricing-entry.tsx'],bundle:true,write:false,platform:'browser',format:'iife',banner:{js:'globalThis.process={env:{}};'},define:{'process.env.NODE_ENV':'"production"','process.env.NEXT_PUBLIC_BECQUEREL_API_ORIGIN':'"https://backend.invalid"'},plugins:[{name:'synthetic-identity',setup(b){b.onResolve({filter:/supabase\/client$/},()=>({path:'identity',namespace:'test'}));b.onLoad({filter:/.*/,namespace:'test'},()=>({contents:`export {auth} from ${JSON.stringify(resolve('tests/migration/browser/pricing-auth.ts'))}; import {auth} from ${JSON.stringify(resolve('tests/migration/browser/pricing-auth.ts'))}; export function createClient(){return {auth};}`,loader:'js',resolveDir:process.cwd()}));}}]}).then(r=>r.outputFiles[0].text);}
async function fixture(run:(f:any)=>Promise<void>){
 const browser=await chromium.launch({executablePath:chrome,headless:true,args:['--disable-background-networking','--disable-component-update','--no-first-run']});
 const context=await browser.newContext({serviceWorkers:'block'}),page=await context.newPage();page.setDefaultTimeout(5000);
 const requests:any[]=[],errors:string[]=[],unexpected:string[]=[];let next:any={status:200,body:{ok:true,updated:12}},release:(()=>void)|undefined;
 page.on('pageerror',(e:Error)=>errors.push(e.message));
 await context.route('**/*',async(route:any)=>{const request=route.request(),url=new URL(request.url());
  if(url.href==='https://frontend.invalid/'){await route.fulfill({contentType:'text/html',body:'<div id="root"></div>'});return;}
  if(url.origin!=='https://backend.invalid'||!['/api/developer/model-pricing','/api/developer/member-analytics'].includes(url.pathname)){unexpected.push(request.url());await route.abort();return;}
  requests.push({url:request.url(),method:request.method(),headers:request.headers(),body:request.postDataJSON()});
  if(request.method()==='GET'){await route.fulfill({json:{data,memberId:null}});return;}
  const response=next;if(response.pending)await new Promise<void>(r=>{release=r;});
  try{if(response.network)await route.abort('timedout');else await route.fulfill({status:response.status,json:response.body});}catch{/* Account cancellation can close the intercepted request. */}
 });
 try{await page.goto('https://frontend.invalid/');await page.addScriptTag({content:await source()});await page.getByText('Configure model pricing',{exact:true}).click();
  for(const [name,value]of Object.entries({model:'synthetic-model',date:'2026-10-01',input:'2',cached:'0.5',output:'8'}))await page.locator(`[name="${name}"]`).fill(value);
  await run({page,requests,setResponse(value:any){next=value;},release(){release?.();},posts:()=>requests.filter(r=>r.method==='POST')});
  assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
 }catch(error){throw new Error(JSON.stringify({errors,unexpected,requests,body:await page.locator('body').textContent()}),{cause:error});}finally{release?.();await context.close();await browser.close();}
}
const save=(p:any)=>p.getByRole('button',{name:'Save price version',exact:true});
async function until(fn:()=>Promise<boolean>){for(let i=0;i<100;i++){if(await fn())return;await new Promise(r=>setTimeout(r,10));}throw Error('Browser assertion deadline');}
test('Chrome pricing form: one mutation, UTC input, success count, direct analytics refresh and preserved controls',()=>fixture(async({page,requests,setResponse,release,posts}:any)=>{
 setResponse({status:200,body:{ok:true,updated:12},pending:true});await page.getByPlaceholder('Name or email').fill('retained search');await page.locator('select').selectOption('cost');
 await page.locator('form').evaluate((form:HTMLFormElement)=>{form.requestSubmit();form.requestSubmit();});await until(async()=>posts().length===1);assert.equal(await page.getByRole('button',{name:'Saving…'}).isDisabled(),true);release();
 await until(async()=>(await page.getByRole('status').textContent()).includes('12 previously unpriced'));
 assert.equal(posts().length,1);assert.equal(posts()[0].url,'https://backend.invalid/api/developer/model-pricing');assert.equal(posts()[0].body.effectiveFrom,'2026-10-01T00:00:00.000Z');assert.match(posts()[0].headers.authorization,/^Bearer synthetic-/);assert.equal(posts()[0].headers.cookie,undefined);
 await until(async()=>requests.filter((r:any)=>r.method==='GET').length===2);assert.equal(await page.getByPlaceholder('Name or email').inputValue(),'retained search');assert.equal(await page.locator('select').inputValue(),'cost');
}));
test('Chrome duplicate rejection is sanitized and retains all entered values',()=>fixture(async({page,setResponse,posts}:any)=>{
 setResponse({status:400,body:{error:{code:'pricing_duplicate',message:'SECRET_SQL'}}});await save(page).click();await until(async()=>(await page.getByRole('status').textContent()).includes('already exist'));assert.equal(posts().length,1);assert.equal(await page.locator('[name=model]').inputValue(),'synthetic-model');assert.equal(await page.locator('[name=cached]').inputValue(),'0.5');assert.doesNotMatch(await page.locator('body').textContent(),/SECRET_SQL/);assert.equal(await save(page).isEnabled(),true);
}));
for(const mode of ['uncertain','timeout'])test('Chrome '+mode+': no replay and explicit verification before another action',()=>fixture(async({page,setResponse,posts}:any)=>{
 setResponse(mode==='timeout'?{network:true}:{status:503,body:{error:{code:'pricing_uncertain',message:'SECRET_SQL'}}});await save(page).click();await page.getByRole('alert').waitFor();assert.equal(await save(page).isDisabled(),true);const checkbox=page.getByRole('checkbox').last();assert.equal(await checkbox.isDisabled(),true);
 await page.getByRole('button',{name:'Refresh analytics to verify'}).click();await until(()=>checkbox.isEnabled());assert.equal(await save(page).isDisabled(),true);await checkbox.check();assert.equal(await save(page).isEnabled(),true);assert.equal(posts().length,1);assert.equal(await page.locator('[name=model]').inputValue(),'synthetic-model');assert.doesNotMatch(await page.locator('body').textContent(),/SECRET_SQL/);
 setResponse({status:200,body:{ok:true,updated:0}});await save(page).click();await until(async()=>(await page.getByRole('status').textContent()).includes('Price saved. 0'));assert.equal(posts().length,2);
}));
for(const action of ['signout','switchAccount','unmount'])test('Chrome '+action+' aborts pending pricing; late response cannot enter another scope',()=>fixture(async({page,setResponse,posts,release}:any)=>{
 setResponse({status:200,body:{ok:true,updated:999},pending:true});await save(page).click();await until(async()=>posts().length===1);await page.evaluate((action:string)=>(window as any).pricingUI[action](),action);release();
 if(action==='signout')await page.getByRole('alert').waitFor();if(action==='switchAccount')await page.getByText('Configure model pricing',{exact:true}).waitFor();
 await page.waitForTimeout(50);assert.equal(posts().length,1);assert.doesNotMatch(await page.locator('body').textContent(),/999|Price saved/);
}));
test('Chrome actual browser deadline preserves uncertainty and ignores late success',()=>fixture(async({page,setResponse,posts,release}:any)=>{
 await page.clock.install();setResponse({status:200,body:{ok:true,updated:777},pending:true});await save(page).click();await until(async()=>posts().length===1);await page.clock.fastForward(195001);await page.getByRole('alert').waitFor();release();assert.equal(await save(page).isDisabled(),true);assert.equal(posts().length,1);assert.doesNotMatch(await page.locator('body').textContent(),/777|Price saved/);
}));
