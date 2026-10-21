import { RouteHarness, USER_A, USER_B } from './route-harness';
export const CONCEPT = '10000000-0000-4000-8000-000000000001', TARGET = '10000000-0000-4000-8000-000000000002', MAPPING = '10000000-0000-4000-8000-000000000003', VALUE = '10000000-0000-4000-8000-000000000004', ARTICLE = '10000000-0000-4000-8000-000000000005', EVENT = '10000000-0000-4000-8000-000000000006';
export const VERSION = '2026-10-04T00:00:00.000Z';
export function privilegedHarness() {
  const h = new RouteHarness().install();
  for (const name of ['radiographics_concepts','radiographics_concept_synonyms','radiographics_article_concepts','second_look_concepts','second_look_concept_aliases','second_look_global_utility','second_look_taxonomy_values','second_look_taxonomy_aliases','second_look_concept_applicability','second_look_catalog_audit','second_look_taxonomy_audit','review_events']) h.tables[name] = [];
  h.tables.second_look_concepts.push({ id: CONCEPT, concept_key: 'synthetic_concept', display_name: 'Synthetic concept', lifecycle_status: 'candidate', canonical_prompt_text: 'Synthetic concept prompt', default_severity: 'medium', merged_into_id: null, created_at: VERSION, updated_at: VERSION }, { id: TARGET, concept_key: 'synthetic_target', display_name: 'Synthetic target', lifecycle_status: 'validated', canonical_prompt_text: null, default_severity: 'medium', merged_into_id: null, created_at: VERSION, updated_at: VERSION });
  h.tables.second_look_taxonomy_values.push({ id: VALUE, dimension: 'modality', key: 'ct', display_name: 'CT', status: 'active', description: null, modality_id: null, created_at: VERSION, updated_at: VERSION });
  h.tables.radiopaedia_topic_mappings.push({ id: MAPPING, canonical_topic: 'Synthetic concept', normalized_topic: 'synthetic concept', radiopaedia_slug: 'synthetic-concept', radiopaedia_url: 'https://radiopaedia.org/articles/synthetic-concept', status: 'candidate', updated_at: VERSION });
  h.tables.radiographics_articles.push({ id: ARTICLE, title: 'Synthetic article', abstract: 'SYNTHETIC_ABSTRACT', journal: 'Synthetic', authors: [], publication_year: 2026, volume: null, issue: null, pages: null, doi: null });
  h.tables.knowledge_topics.push({ topic_key: 'synthetic_topic', title: 'Synthetic topic', content: { associations: [], imagingPearls: [], mimics: [], managementImplications: [], boardPearl: null }, created_at: VERSION, updated_at: VERSION });
  h.tables.second_look_exposures.push({ id: crypto.randomUUID(), second_look_concept_id: CONCEPT, review_event_id: EVENT, user_id: USER_A, context_scope: 'synthetic_scope' });
  const original = h.fetch;
  h.fetch = async (input, init) => {
    const req = new Request(input, init), url = new URL(req.url), table = url.pathname.slice('/rest/v1/'.length);
    if (url.origin !== 'https://migration-db.invalid' || table.startsWith('rpc/')) return original(input, init);
    const rows = h.tables[table]; if (!rows) return original(input, init);
    const body = ['PATCH','POST'].includes(req.method) ? await req.json() : undefined;
    h.calls.push({ table, method: req.method, query: url.search, body });
    const json = (data: unknown, status = 200) => Response.json(data, { status });
    if (h.failures.has(table)) return json({ message: 'SENSITIVE_SQL_ERROR', code: '23505' }, 400);
    const match = (row: any) => [...url.searchParams].every(([key, value]) => {
      if (['select','order','limit','offset','on_conflict','columns'].includes(key)) return true;
      if (key === 'or') return value.slice(1,-1).split(',').some(clause => { const [field, op, ...rest] = clause.split('.'); return op === 'eq' && String(row[field]) === rest.join('.'); });
      if (value.startsWith('eq.')) return String(row[key]) === value.slice(3);
      if (value.startsWith('neq.')) return String(row[key]) !== value.slice(4);
      if (value === 'not.is.null') return row[key] != null;
      if (value.startsWith('in.')) return value.slice(4,-1).split(',').map(v=>v.replaceAll('"','')).includes(String(row[key]));
      throw new Error('Unsupported privileged fixture operator');
    });
    let selected = rows.filter(match);
    if (req.method === 'PATCH') selected.forEach(row=>Object.assign(row,body));
    if (req.method === 'DELETE') h.tables[table]=rows.filter(row=>!match(row));
    if (req.method === 'POST') { selected=[]; for (const item of Array.isArray(body)?body:[body]) { const keys=(url.searchParams.get('on_conflict')??'id').split(','); const existing=rows.find(row=>keys.every(key=>item[key]!=null&&row[key]===item[key])); if(existing) {if(!req.headers.get('prefer')?.includes('ignore-duplicates'))Object.assign(existing,item);selected.push(existing);}else{const row={id:crypto.randomUUID(),...item};rows.push(row);selected.push(row);} } }
    const count=selected.length;
    selected=selected.slice(Number(url.searchParams.get('offset')??0),Number(url.searchParams.get('offset')??0)+Number(url.searchParams.get('limit')??selected.length));
    const fields=url.searchParams.get('select');if(fields&&fields!=='*')selected=selected.map(row=>Object.fromEntries(fields.split(',').filter(key=>key in row).map(key=>[key,row[key]])));
    if(req.method==='HEAD')return new Response(null,{headers:{'Content-Range':`0-${Math.max(0,count-1)}/${count}`}});
    if(req.headers.get('accept')?.includes('vnd.pgrst.object'))return selected.length===1?json(selected[0]):json({message:'No single row',code:'PGRST116',details:`${selected.length} rows`},406);
    return json(selected);
  };
  h.tables.allowed_users.forEach(row=>Object.assign(row,{can_manage_second_look_catalog:true,can_manage_radiopaedia:true}));
  h.rpc = async (name, body) => {
    if (name === 'preview_second_look_review_purge') return { reviewEventId: body.p_review_event_id, createdAt: VERSION, exposureCount: 1, feedbackEventCount: 0 };
    if (name === 'purge_second_look_review') return { reviewEventId: body.p_review_event_id, purged: true };
    if (name === 'replace_second_look_applicability' || name === 'map_second_look_taxonomy_value') return null;
    throw new Error('Unexpected privileged fixture RPC');
  };
  return h;
}
