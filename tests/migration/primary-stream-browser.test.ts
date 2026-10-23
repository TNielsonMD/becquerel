import test from 'node:test';import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';import {createRequire} from 'node:module';import {resolve} from 'node:path';
const require=createRequire(import.meta.url),{chromium}=require(process.env.BECQUEREL_BROWSER_TEST_MODULE||'playwright-core');
test('Chrome primary streaming: final UI, loading, ownership, no replay, direct network and unchanged interactions',async()=>{
 const child=spawn(process.execPath,['--conditions=react-server','--import','tsx','tests/migration/frontend/primary-browser-fixture.ts'],{env:{PATH:process.env.PATH,NODE_ENV:'test',MOCK_AI:'true'},stdio:['ignore','pipe','pipe']});let stderr='';child.stderr.on('data',b=>stderr+=b);
 const address=await new Promise<any>((resolve,reject)=>{let text='';child.stdout.on('data',b=>{text+=b;for(const line of text.split('\n'))try{const x=JSON.parse(line);if(x.frontend)resolve(x);}catch{}});child.once('exit',()=>reject(Error('Fixture exited: '+stderr)));});
 const browser=await chromium.launch({executablePath:process.env.BECQUEREL_TEST_CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-background-networking','--disable-component-update']});
 try{const context=await browser.newContext({serviceWorkers:'block',permissions:['clipboard-read','clipboard-write']}),page=await context.newPage();page.setDefaultTimeout(6000);const requests:any[]=[],errors:string[]=[];let fault='';
  page.on('pageerror',(e:Error)=>errors.push(e.message));
  await context.route('**/*',async(route:any)=>{const req=route.request(),url=new URL(req.url());assert.ok([new URL(address.frontend).origin,address.backend].includes(url.origin),'Unexpected network origin');assert.ok(!url.search);if(url.origin===address.backend&&req.method()!=='OPTIONS'){assert.equal(req.headers().cookie,undefined);if(['/api/review','/api/impression'].includes(url.pathname))assert.equal(req.headers().accept,'application/vnd.becquerel.clinical.v1+ndjson');requests.push({path:url.pathname,body:req.postData(),headers:req.headers()});if(fault&&['/api/review','/api/impression'].includes(url.pathname)){if(fault==='network'){await route.abort('connectionreset');return;}await route.fulfill({contentType:'application/vnd.becquerel.clinical.v1+ndjson',body:fault==='terminal'?JSON.stringify({v:1,type:'error',code:'operation_timeout'})+'\n':JSON.stringify({v:1,type:'result',data:{impression:['SHOULD_NOT_ATTACH'],reconciliationAlerts:[]}})});return;}}await route.continue();});
  await page.goto(address.frontend);const report=page.getByRole('textbox',{name:'Radiology report'}),review=()=>page.locator('button.review-button');
  const fill=async(label='A')=>report.fill('SYNTHETIC CASE_'+label+'. FINDINGS: A renal lesion is described. IMPRESSION: Renal lesion.');
  const action=async(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await fill();await action('Hold provider');await review().evaluate((button:HTMLButtonElement)=>{button.click();button.click();});await page.getByRole('button',{name:'Reviewing…',exact:true}).waitFor();
  assert.equal(requests.filter(x=>x.path==='/api/review').length,1);assert.equal(await page.getByText('Synthetic impression A.',{exact:true}).count(),0);
  await action('Release all providers');await page.getByText('Synthetic impression A.',{exact:true}).first().waitFor();
  assert.ok(await page.getByText('Synthetic venous assessment',{exact:true}).count());
  const apply=page.getByRole('button',{name:'Apply impression',exact:true});await apply.click();await page.getByRole('button',{name:'Undo',exact:true}).click();assert.ok((await report.inputValue()).includes('CASE_A'));
  await page.getByRole('button',{name:'Copy current report'}).click();assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),await report.inputValue());
  await action('Hold provider');await review().click();await page.getByRole('button',{name:'Reviewing…',exact:true}).waitFor();await fill('B');await action('Release all providers');await review().waitFor({state:'visible'});assert.equal(await page.getByText('Synthetic impression A.',{exact:true}).count(),0);
  await review().click();await page.getByText('Synthetic impression B.',{exact:true}).first().waitFor();
  await action('Hold provider');await review().click();await page.getByRole('button',{name:'Reviewing…',exact:true}).waitFor();await action('Switch account');await action('Release all providers');assert.equal(await report.inputValue(),'');assert.equal(await page.getByText('Synthetic impression B.',{exact:true}).count(),0);
  await fill();await action('Fail next provider');await review().click();await page.getByText('The review could not be completed. Please try again when ready.',{exact:true}).waitFor();
  await action('Impression Only');await fill();await review().click();await page.getByText('Synthetic reconciliation alert.',{exact:true}).waitFor();assert.ok(requests.some(x=>x.path==='/api/impression'));
  for(const mode of ['truncated','terminal','network']){fault=mode;await report.fill('SYNTHETIC '+mode+' report. FINDINGS: A renal lesion.');const before=requests.filter(x=>x.path==='/api/impression').length;await review().click();await page.getByText(/Completion is uncertain/).first().waitFor();assert.equal(requests.filter(x=>x.path==='/api/impression').length,before+1);assert.equal(await page.getByText('SHOULD_NOT_ATTACH',{exact:true}).count(),0);}
  assert.ok(requests.length>=4);assert.equal(errors.length,0,errors.join('\n'));
  assert.equal(await page.evaluate(()=>Object.keys(localStorage).some(k=>/report|clinical|case/i.test(k))),false);
  await context.close();
 }finally{await browser.close();child.kill('SIGTERM');await new Promise<void>(r=>child.once('exit',()=>r()));}
});
