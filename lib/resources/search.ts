import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { SEED_TOPICS } from '@/lib/learn/seedRepository';
import { canonicalConceptKey, normalizeKey } from '@/lib/radiographics/normalize';
import type { BecquerelResource, ResourceSearchInput } from './types';

export type CatalogEntry = { id: string; key: string; title: string; aliases: string[]; kind: 'concept' | 'learn_topic' | 'radiopaedia'; clinical: boolean; url?: string };
export type ArticleMatch = { conceptId: string; importance: string; relevance: number; article: { id: string; title: string; doi?: string | null; journal?: string | null; publication_year?: number | null; rsna_url?: string | null } };
type Repository = { catalog: () => Promise<CatalogEntry[]>; articles: (conceptIds: string[]) => Promise<ArticleMatch[]> };
const words = (text: string) => ` ${normalizeKey(text).split('_').map(word => word.length > 4 && word.endsWith('s') && !word.endsWith('sis') ? word.slice(0, -1) : word).join(' ')} `;
const present = (haystack: string, value: string) => value.length > 2 && haystack.includes(words(value));
let catalogCache: { expires: number; data: CatalogEntry[] } | undefined;
let pendingCatalog: Promise<CatalogEntry[]> | undefined;

async function loadCatalog(): Promise<CatalogEntry[]> {
  if (catalogCache && catalogCache.expires > Date.now()) return catalogCache.data;
  if (pendingCatalog) return pendingCatalog;
  pendingCatalog = (async () => {
    const entries: CatalogEntry[] = Object.values(SEED_TOPICS).map(t => ({ id: t.topicKey, key: t.topicKey, title: t.title, aliases: [], kind: 'learn_topic', clinical: true }));
    const db = createAdminClient();
    // Only public catalog metadata is cached. No clinical request data enters a query/cache.
    const definitions = [
      ['radiographics_concepts', 'id,canonical_name,normalized_key,concept_type,radiographics_concept_synonyms(normalized_synonym)'],
      ['knowledge_topics', 'topic_key,title'],
      ['radiopaedia_topic_mappings', 'id,canonical_topic,normalized_topic,radiopaedia_url,status'],
    ] as const;
    const results = await Promise.allSettled(definitions.map(async ([table, select]) => {
      const page = async (offset: number, count = false) => {
        let query = db.from(table).select(select, count ? { count: 'exact' } : {}).order(table === 'knowledge_topics' ? 'topic_key' : 'id').range(offset, offset + 999);
        if (table === 'radiopaedia_topic_mappings') query = query.eq('status', 'verified');
        const { data, error, count: total } = await query.abortSignal(AbortSignal.timeout(3000));
        if (error) throw new Error('Internal catalog unavailable.');
        return { rows: data as Record<string, any>[] ?? [], total };
      };
      const first = await page(0, true);
      const offsets = Array.from({ length: Math.ceil(Math.min(first.total ?? first.rows.length, 20_000) / 1000) - 1 }, (_, index) => (index + 1) * 1000);
      const rest = await Promise.all(offsets.map(offset => page(offset)));
      return [...first.rows, ...rest.flatMap(result => result.rows)];
    }));
    const concepts = results[0].status === 'fulfilled' ? results[0].value : [];
    for (const c of concepts) entries.push({ id: c.id, key: c.normalized_key, title: c.canonical_name, aliases: (c.radiographics_concept_synonyms ?? []).map((s: { normalized_synonym: string }) => s.normalized_synonym), kind: 'concept', clinical: !['modality', 'subspecialty', 'anatomy'].includes(c.concept_type) });
    const topics = results[1].status === 'fulfilled' ? results[1].value : [];
    for (const t of topics) if (!entries.some(e => e.kind === 'learn_topic' && e.key === t.topic_key)) entries.push({ id: t.topic_key, key: t.topic_key, title: t.title, aliases: [], kind: 'learn_topic', clinical: true });
    const mappings = results[2].status === 'fulfilled' ? results[2].value : [];
    for (const m of mappings) entries.push({ id: m.id, key: normalizeKey(m.normalized_topic), title: m.canonical_topic, aliases: [], kind: 'radiopaedia', clinical: true, url: m.radiopaedia_url });
    // Retry outages soon, rather than caching an incomplete catalog for five minutes.
    catalogCache = { data: entries, expires: Date.now() + (results.some(r => r.status === 'rejected') ? 10_000 : 300_000) };
    return entries;
  })().catch(() => Object.values(SEED_TOPICS).map(t => ({ id: t.topicKey, key: t.topicKey, title: t.title, aliases: [], kind: 'learn_topic' as const, clinical: true }))).finally(() => { pendingCatalog = undefined; });
  return pendingCatalog;
}
async function loadArticles(conceptIds: string[], signal?: AbortSignal): Promise<ArticleMatch[]> {
  signal?.throwIfAborted();
  if (!conceptIds.length) return [];
  const { data, error } = await createAdminClient(signal).from('radiographics_article_concepts')
    .select('concept_id,importance,relevance_score,radiographics_articles!inner(id,title,doi,journal,publication_year,rsna_url)')
    .in('concept_id', conceptIds).order('relevance_score', { ascending: false }).limit(250).abortSignal(signal ? AbortSignal.any([signal, AbortSignal.timeout(3000)]) : AbortSignal.timeout(3000));
  if (error) throw new Error('Internal articles unavailable.');
  return (data ?? []).map(row => ({ conceptId: row.concept_id, importance: row.importance, relevance: Number(row.relevance_score), article: row.radiographics_articles as unknown as ArticleMatch['article'] }));
}
const repository: Repository = { catalog: loadCatalog, articles: loadArticles };

export async function searchBecquerelResources(input: ResourceSearchInput, repo: Repository = repository, signal?: AbortSignal): Promise<BecquerelResource[]> {
  signal?.throwIfAborted();
  const catalog = await repo.catalog();
  signal?.throwIfAborted();
  const question = words(input.query ?? ''), caseText = words(input.caseText ?? '');
  const supplied = new Set((input.concepts ?? []).map(canonicalConceptKey));
  const tokens = (text: string) => new Set(text.trim().split(/\s+/).map(canonicalConceptKey));
  const caseTokens = tokens(caseText), questionTokens = tokens(question);
  const matches = new Map<string, { entry: CatalogEntry; score: number }>();
  for (const entry of catalog) {
    // Canonical normalization also handles common acronyms such as IPMN/HCC.
    const strength = (text: string, tokens: Set<string>) => {
      if (present(text, entry.key) || present(text, entry.title) || tokens.has(canonicalConceptKey(entry.key))) return 1;
      // A broad one-word alias like “torsion” must not promote an unrelated organ-
      // torsion article above direct testicular/scrotal matches.
      return Math.max(0, ...entry.aliases.filter(a => present(text, a)).map(a => normalizeKey(a).split('_').length > 1 ? .8 : .45));
    };
    const caseScore = supplied.has(canonicalConceptKey(entry.key)) ? 3.4 : strength(caseText, caseTokens) * 3;
    const questionStrength = strength(question, questionTokens);
    const score = caseScore ? caseScore + questionStrength * .35 : questionStrength * 2;
    if (!entry.clinical || score < 1.5) continue;
    matches.set(entry.id, { entry, score });
  }
  const resources = new Map<string, BecquerelResource>();
  const allowed = (type: BecquerelResource['type']) => !input.types?.length || input.types.includes(type);
  const specific = [...matches.values()].sort((a, b) => b.score - a.score).slice(0, 40);
  if (allowed('radiographics_article')) {
    signal?.throwIfAborted();
    const ids = specific.filter(m => m.entry.kind === 'concept').map(m => m.entry.id);
    const articles = await (repo === repository ? loadArticles(ids, signal) : repo.articles(ids));
    signal?.throwIfAborted();
    for (const row of articles) {
      const match = matches.get(row.conceptId); if (!match || !row.article?.id || !row.article.title) continue;
      const clinicalScore = match.score * (row.importance === 'primary' ? 1 : row.importance === 'major' ? .8 : .45) * Math.max(0, Math.min(1, row.relevance));
      if (clinicalScore < 1.5) continue;
      // Taxonomy/title fit is only a tie-breaker; it can never qualify a weak clinical match.
      const studyTerms = [input.modality, input.studyType, ...input.bodyRegions ?? [], ...input.contextTags ?? []].filter((term): term is string => Boolean(term));
      const score = clinicalScore + (studyTerms.some(term => words(row.article.title).includes(words(term))) ? .08 : 0);
      const key = `radiographics:${row.article.id}`, previous = resources.get(key);
      if (previous) { previous.relevanceScore = Math.max(previous.relevanceScore, score) + .15; previous.canonicalConceptKeys.push(match.entry.key); previous.matchedConcepts.push(match.entry.title); }
      else resources.set(key, { id: row.article.id, type: 'radiographics_article', title: row.article.title, relevanceScore: score, saveable: true,
        ...(row.article.doi ? { doi: row.article.doi } : {}), ...(row.article.journal ? { journal: row.article.journal } : {}), ...(row.article.publication_year ? { publicationYear: row.article.publication_year } : {}), ...(row.article.rsna_url ? { url: row.article.rsna_url } : {}), canonicalConceptKeys: [match.entry.key], matchedConcepts: [match.entry.title] });
    }
  }
  for (const { entry, score } of specific) {
    if (entry.kind === 'learn_topic' && allowed('learn_topic')) resources.set(`topic:${entry.id}`, { id: entry.id, type: 'learn_topic', title: entry.title, relevanceScore: score * .8, canonicalConceptKeys: [entry.key], matchedConcepts: [entry.title], saveable: true });
    if (entry.kind === 'radiopaedia' && allowed('radiopaedia') && entry.url) resources.set(`radiopaedia:${entry.id}`, { id: entry.id, type: 'radiopaedia', title: entry.title, url: entry.url, relevanceScore: score * .8, canonicalConceptKeys: [entry.key], matchedConcepts: [entry.title], saveable: false });
  }
  const excluded = new Set(input.excludeIds ?? []);
  return [...resources.values()].filter(resource => !excluded.has(resource.id)).sort((a, b) => b.relevanceScore - a.relevanceScore || a.title.localeCompare(b.title)).slice(0, Math.min(2, Math.max(1, input.limit ?? 2)));
}
