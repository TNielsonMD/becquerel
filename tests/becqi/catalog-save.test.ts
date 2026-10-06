import test from 'node:test';
import assert from 'node:assert/strict';
import { saveCatalogArticle } from '../../lib/library/save-catalog-article';
test('catalog saves validate the existing article, use the stable deduplication key, and persist no client metadata',async()=>{
 const writes: {row:Record<string,unknown>;options:unknown}[]=[];let requested='';
 const db={from(table:string){return table==='radiographics_articles'?{select(){return this;},eq(field:string,id:string){assert.equal(field,'id');requested=id;return this;},async maybeSingle(){return {data:requested==='verified-id'?{id:requested}:null,error:null};}}:{async upsert(row:Record<string,unknown>,options:unknown){writes.push({row,options});return {error:null};}};}} as unknown as Parameters<typeof saveCatalogArticle>[2];
 await saveCatalogArticle('authorized-user','verified-id',db);await saveCatalogArticle('authorized-user','verified-id',db);
 assert.deepEqual(writes[0],writes[1]);assert.deepEqual(writes[0].options,{onConflict:'user_id,source_type,source_id'});
 assert.equal(writes[0].row.radiographics_article_id,'verified-id');assert.equal(writes[0].row.external_title,null);assert.equal(writes[0].row.external_summary,null);
 assert.deepEqual(Object.keys(writes[0].row).sort(),['user_id','source_type','source_id','radiographics_article_id','external_title','external_summary','external_publication_year','external_url'].sort());
 await assert.rejects(saveCatalogArticle('authorized-user','invented-id',db),/not found/);assert.equal(writes.length,2);
});
