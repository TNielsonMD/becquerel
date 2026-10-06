import test from 'node:test';
import assert from 'node:assert/strict';
import { searchBecquerelResources, type CatalogEntry, type ArticleMatch } from '../../lib/resources/search';
import { resourceIntent, internalResourceReply, asksForMoreResources, lookupBecqiResources } from '../../lib/becqi/internal-resources';
import { resourceSaveTarget } from '../../lib/ui/resource-save';
import type { BecquerelResource } from '../../lib/resources/types';
import { BecqiRequestSchema } from '../../lib/becqi/context';
import { advanceCaseContext } from '../../lib/case-context/derive';
import { BECQI_PROMPT } from '../../lib/becqi/prompt';
const catalog: CatalogEntry[] = [
  { id:'torsion',key:'testicular_torsion',title:'Testicular torsion',aliases:['torsion preserved flow','spermatic cord whirlpool sign'],kind:'concept',clinical:true },
  { id:'infection',key:'epididymo_orchitis',title:'Epididymo-orchitis',aliases:['epididymitis'],kind:'concept',clinical:true },
  { id:'ipmn',key:'intraductal_papillary_mucinous_neoplasm',title:'Intraductal papillary mucinous neoplasm',aliases:['ipmn'],kind:'concept',clinical:true },
  { id:'gu',key:'genitourinary',title:'Genitourinary',aliases:[],kind:'concept',clinical:false },
  { id:'topic',key:'testicular_torsion',title:'Testicular torsion',aliases:[],kind:'learn_topic',clinical:true },
  { id:'mapped',key:'testicular_torsion',title:'Testicular torsion',aliases:[],kind:'radiopaedia',clinical:true,url:'https://radiopaedia.org/articles/testicular-torsion' },
];
const article = (id:string,title:string,doi?:string) => ({ id,title,doi,journal:'RadioGraphics',publication_year:2024,rsna_url:`https://pubs.rsna.org/doi/${doi ?? id}` });
const relations: ArticleMatch[] = [
  {conceptId:'torsion',importance:'primary',relevance:.95,article:article('scrotal','Verified scrotal fixture','10.1148/fixture')},
  {conceptId:'infection',importance:'supporting',relevance:.1,article:article('weak','Weak unrelated fixture')},
  {conceptId:'ipmn',importance:'primary',relevance:.95,article:article('pancreatic','Verified pancreatic fixture')},
  {conceptId:'gu',importance:'primary',relevance:1,article:article('generic','Generic GU fixture')},
];
let requestedIds: string[] = [];
const repo = { catalog:async()=>catalog, articles:async(ids:string[])=>{requestedIds=ids;return relations.filter(r=>ids.includes(r.conceptId));} };
test('canonical case/synonym matching surfaces only real strong relationships, above explicit unrelated question',async()=>{
 const result=await searchBecquerelResources({query:'Any papers on IPMN?',types:['radiographics_article'],concepts:['testicular_torsion','genitourinary'],caseText:'epididymo-orchitis'},repo);
 assert.equal(result[0].id,'scrotal');assert.ok(result.some(r=>r.id==='pancreatic'));assert.ok(!result.some(r=>['weak','generic'].includes(r.id)));
 assert.equal(result[0].doi,'10.1148/fixture');assert.deepEqual(result[0].matchedConcepts,['Testicular torsion']);assert.ok(!requestedIds.includes('gu'));
});
test('resource filters restrict RadioGraphics, verified mappings and existing Learn topics',async()=>{
 for(const type of ['radiographics_article','radiopaedia','learn_topic'] as const){const result=await searchBecquerelResources({query:'testicular torsion',types:[type]},repo);assert.ok(result.length);assert.ok(result.every(r=>r.type===type));if(type==='radiopaedia')assert.equal(result[0].saveable,false);}
});
test('study fit only breaks ties between already strong clinical matches',async()=>{
 const result=await searchBecquerelResources({concepts:['testicular_torsion'],bodyRegions:['Scrotal'],types:['radiographics_article']},{catalog:async()=>catalog,articles:async()=>[
 {conceptId:'torsion',importance:'primary',relevance:.9,article:article('general','Verified broader torsion fixture')},
 {conceptId:'torsion',importance:'primary',relevance:.9,article:article('specific','Verified Scrotal torsion fixture')},
 {conceptId:'torsion',importance:'supporting',relevance:.1,article:article('weak','Weak Scrotal fixture')},
 ]});assert.equal(result[0].id,'specific');assert.ok(!result.some(r=>r.id==='weak'));
});
test('unknown and weak cases return no resources, and absent DOI/PMID/year are not invented',async()=>{
 assert.deepEqual(await searchBecquerelResources({query:'Intentionally absent topic xyzzy'},repo),[]);
 assert.deepEqual(await searchBecquerelResources({concepts:['epididymo_orchitis'],types:['radiographics_article']},repo),[]);
 const result=await searchBecquerelResources({query:'IPMN',types:['radiographics_article']},repo);assert.equal(result[0].id,'pancreatic');assert.equal(result[0].doi,undefined);assert.equal(result[0].pmid,undefined);
});
test('resource intent is deterministic, distinct from external web-search mode, and filters explicit requests',()=>{
 for(const message of ['Have any suggested readings for this case?','Does Becquerel have anything I can save?','Save that paper for later.','Anything in Becquerel on torsion?'])assert.equal(resourceIntent(message).requested,true);
 assert.deepEqual(resourceIntent('Any RadioGraphics papers?').types,['radiographics_article']);assert.deepEqual(resourceIntent('Radiopaedia links?').types,['radiopaedia']);assert.deepEqual(resourceIntent('Anything I can save to Learn?').types,['learn_topic']);assert.equal(resourceIntent('What is the differential?').requested,false);
 assert.equal(resourceIntent('What is the source of bleeding?').requested,false);assert.equal(resourceIntent('Relevant Learn topics?').requested,true);
});
test('raw clinical text never reaches repository queries and broad aliases cannot outrank direct matches',async()=>{
 const expanded=[...catalog,{id:'other',key:'uncommon_organ_torsion',title:'Uncommon organ torsion',aliases:['torsion'],kind:'concept' as const,clinical:true},{id:'cyst',key:'pancreatic_cystic_lesions',title:'Pancreatic cystic lesions',aliases:['pancreatic cysts'],kind:'concept' as const,clinical:true}];
 let ids:string[]=[];
 const result=await searchBecquerelResources({caseText:'PRIVATE_MARKER_123 testicular torsion pancreatic cyst',types:['radiographics_article']},{catalog:async()=>expanded,articles:async requested=>{ids=requested;return [{conceptId:'cyst',importance:'primary',relevance:.99,article:article('cyst','Verified cyst fixture')},...relations];}});
 assert.ok(!JSON.stringify(ids).includes('PRIVATE_MARKER'));assert.ok(!ids.includes('other'));assert.ok(result.some(r=>r.id==='cyst'));
});
test('discovery replies are metadata-derived, never model-authored catalog citations/disclaimers',async()=>{
 const resources=await searchBecquerelResources({query:'testicular torsion'},repo);
 const reply=internalResourceReply({requested:true,available:true,resources});assert.match(reply,/I’d start with/);assert.doesNotMatch(reply,/don't have access|can’t verify|Verified scrotal fixture/);
 const empty=internalResourceReply({requested:true,available:true,resources:[]});assert.match(empty,/strong matching resource/);assert.doesNotMatch(empty,/DOI|PMID|access/);
 assert.match(BECQI_PROMPT,/Never invent an internal article/);assert.doesNotMatch(BECQI_PROMPT,/Resource search is unavailable/);
});
test('Library targets contain verified keys only; supported saves deduplicate by the same stable key',()=>{
 const base: BecquerelResource={id:'verified-id',type:'radiographics_article',title:'Verified title',relevanceScore:3,canonicalConceptKeys:[],matchedConcepts:[],saveable:true};
 const rg=resourceSaveTarget(base)!;assert.equal(rg.endpoint,'/api/saved-articles');assert.deepEqual(rg.body,{sourceType:'radiographics',sourceId:'verified-id'});assert.deepEqual(resourceSaveTarget(base),rg);
 assert.deepEqual(resourceSaveTarget({...base,type:'learn_topic'})?.body,{topicKey:'verified-id',source:'becqi'});
 assert.deepEqual(resourceSaveTarget({...base,type:'paper'})?.body,{sourceType:'paper',sourceId:'verified-id'});
 assert.equal(resourceSaveTarget({...base,type:'radiopaedia',saveable:false}),null);assert.doesNotMatch(JSON.stringify(rg.body),/Verified title|summary|report|answer/);
});

test('five strong matches are capped at two, a single match is kept, and further requests exclude shown items',async()=>{
 const strong=Array.from({length:5},(_,i)=>({conceptId:'torsion',importance:'primary',relevance:.99-i*.03,article:article(`match-${i}`,`Strong match ${i}`)}));
 const repository={catalog:async()=>catalog,articles:async()=>strong};
 const input={concepts:['testicular_torsion'],types:['radiographics_article'] as const};
 const first=await searchBecquerelResources({...input,types:[...input.types],limit:5},repository);
 assert.deepEqual(first.map(r=>r.id),['match-0','match-1']);
 const next=await searchBecquerelResources({...input,types:[...input.types],excludeIds:first.map(r=>r.id)},repository);
 assert.deepEqual(next.map(r=>r.id),['match-2','match-3']);
 const single=await searchBecquerelResources({...input,types:[...input.types]},{...repository,articles:async()=>strong.slice(0,1)});
 assert.equal(single.length,1);
});
test('another/anything else retrieves new resources using visible context, with current case authoritative',async()=>{
 const id='00000000-0000-4000-8000-000000000001';
 for(const message of ['Give me another article.','Anything else?']){
  assert.equal(asksForMoreResources(message),true);
  const input=BecqiRequestSchema.parse({message,sessionId:id,turnNumber:2,shownResourceIds:['scrotal'],history:[{role:'user',content:'Any RadioGraphics articles on testicular torsion?'}]});
  let searched=false;
  const result=await lookupBecqiResources(input,async query=>{searched=true;assert.equal(query.limit,2);assert.deepEqual(query.excludeIds,['scrotal']);assert.match(query.query!,/testicular torsion/);return[];});
  assert.equal(result.requested,true);assert.equal(searched,true);
  const caseContext=advanceCaseContext(null,{report:'Pancreatic cystic lesion.',original:'Pancreatic cystic lesion.',review:null,impressionOnly:null,reviewMode:'full'})!;
  await lookupBecqiResources({...input,caseContext},async query=>{assert.doesNotMatch(query.query!,/testicular torsion/);assert.match(query.caseText!,/Pancreatic cystic lesion/);return[];});
 }
 const normal=BecqiRequestSchema.parse({message:'Anything else?',sessionId:id,turnNumber:4,shownResourceIds:['scrotal'],history:[{role:'user',content:'Any articles on torsion?'},{role:'user',content:'What is the differential for pancreatic cysts?'}]});
 const result=await lookupBecqiResources(normal,async()=>{assert.fail('A normal clinical follow-up must not become a resource request.');});
 assert.equal(result.requested,false);
});
