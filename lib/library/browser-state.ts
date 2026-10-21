import { z } from 'zod';
import type { ResourceCollection, ResourceDestination } from './browser-transport';
const topic = z.object({ id: z.string(), topic_key: z.string(), title: z.string(), description: z.string(), icon_key: z.string().nullable(), source: z.string(), saved_at: z.string() });
const globalArticle = z.object({ id: z.string(), title: z.string(), generated_summary: z.string().nullable(), publication_year: z.number().nullable(), rsna_url: z.string() });
const article = z.object({ id: z.string(), source_type: z.enum(['radiographics', 'radiopaedia', 'acr', 'paper']), source_id: z.string(), external_title: z.string().nullable(), external_summary: z.string().nullable(), external_publication_year: z.number().nullable(), external_url: z.string().nullable(), external_doi: z.string().nullable().optional(), external_journal: z.string().nullable().optional(), created_at: z.string(), radiographics_articles: z.union([globalArticle, z.array(globalArticle)]).nullable() });
export type SavedTopicRow = z.infer<typeof topic>;
export type SavedArticleRow = z.infer<typeof article>;
export type ResourceState = { status: 'loading' | 'ready' | 'error'; error: string; topicKeys: Set<string>; articleKeys: Set<string>; topics: SavedTopicRow[]; articles: SavedArticleRow[]; pending: Set<string> };
export type ResourceRequest = (destination: ResourceDestination, method: 'GET' | 'POST' | 'DELETE', body: object | undefined, signal: AbortSignal) => Promise<unknown>;
const initial = (): ResourceState => ({ status: 'loading', error: '', topicKeys: new Set(), articleKeys: new Set(), topics: [], articles: [], pending: new Set() });
/** One owner per mounted workspace. Epochs guard navigation/account changes; locks
 * prevent overlapping same-resource mutations. No cross-request authorization cache. */
export function resourceController(request: ResourceRequest, full: boolean, changed: () => void = () => {}) {
  let topicOrder: string[] = [], articleOrder: string[] = [];
  let state = initial(), epoch = 0, disposed = false, blocked = false, loading: AbortController | undefined, reloadPending = false;
  const mutations = new Set<AbortController>(), listeners = new Set<() => void>();
  function publish(value: ResourceState) { if (!disposed) { state = value; for (const listener of listeners) listener(); } }
  async function load() {
    if (disposed || blocked) return;
    if (state.pending.size) { reloadPending = true; return; }
    loading?.abort(); loading = new AbortController(); const signal = loading.signal, generation = ++epoch;
    publish({ ...state, status: 'loading', error: '' });
    try {
      let data: Partial<ResourceState>;
      if (full) {
        const result = z.object({ topics: z.array(topic), articles: z.array(article) }).parse(await request('library', 'GET', undefined, signal));
        data = { ...result, topicKeys: new Set(result.topics.map(row => row.topic_key)), articleKeys: new Set(result.articles.map(row => `${row.source_type}:${row.source_id}`)) };
      } else {
        // Observe both reads; one failure cannot present a partial saved state.
        const results = await Promise.allSettled([request('topics', 'GET', undefined, signal), request('articles', 'GET', undefined, signal)]);
        if (results.some(result => result.status === 'rejected')) throw new Error();
        const [topics, articles] = results as PromiseFulfilledResult<unknown>[];
        data = { topicKeys: new Set(z.object({ topicKeys: z.array(z.string()) }).parse(topics.value).topicKeys), articleKeys: new Set(z.object({ articleKeys: z.array(z.string()) }).parse(articles.value).articleKeys) };
      }
      if (generation === epoch && !signal.aborted) {
        if (data.topics) topicOrder = data.topics.map(row => row.topic_key);
        if (data.articles) articleOrder = data.articles.map(row => `${row.source_type}:${row.source_id}`);
        publish({ ...state, ...data, status: 'ready', error: '' });
      }
    } catch (error) { if (generation === epoch && !signal.aborted) publish({ ...state, status: 'error', error: error instanceof Error && error.name === 'ResourceTransportError' ? error.message : 'Unable to load your library. Please retry.' }); }
  }
  async function mutate(collection: ResourceCollection, key: string, method: 'POST' | 'DELETE', body: object) {
    const lock = `${collection}:${key}`;
    if (disposed || blocked || state.status !== 'ready' || state.pending.has(lock)) return;
    loading?.abort(); ++epoch;
    const before = state, controller = new AbortController(); mutations.add(controller);
    const setKey = collection === 'topics' ? 'topicKeys' : 'articleKeys';
    const keys = new Set(state[setKey]); if (method === 'DELETE') keys.delete(key); else keys.add(key);
    publish({ ...state, [setKey]: keys, topics: collection === 'topics' && method === 'DELETE' ? state.topics.filter(row => row.topic_key !== key) : state.topics, articles: collection === 'articles' && method === 'DELETE' ? state.articles.filter(row => `${row.source_type}:${row.source_id}` !== key) : state.articles, pending: new Set(state.pending).add(lock), error: '' });
    try {
      z.object({ ok: z.literal(true) }).parse(await request(collection, method, body, controller.signal));
      if (!disposed && !controller.signal.aborted) changed();
    } catch {
      if (!disposed && !controller.signal.aborted) {
        // Restore only this resource, without overwriting another resource's work.
        const restored = new Set(state[setKey]); if (before[setKey].has(key)) restored.add(key); else restored.delete(key);
        const topics = collection === 'topics' ? restoreRow(state.topics, before.topics, row => row.topic_key === key) : state.topics;
        const articles = collection === 'articles' ? restoreRow(state.articles, before.articles, row => `${row.source_type}:${row.source_id}` === key) : state.articles;
        const sortedTopics = [...topics].sort((a, b) => topicOrder.indexOf(a.topic_key) - topicOrder.indexOf(b.topic_key));
        const sortedArticles = [...articles].sort((a, b) => articleOrder.indexOf(`${a.source_type}:${a.source_id}`) - articleOrder.indexOf(`${b.source_type}:${b.source_id}`));
        publish({ ...state, [setKey]: restored, topics: sortedTopics, articles: sortedArticles, error: 'The saved resource could not be updated. Please retry.' });
      }
    } finally {
      mutations.delete(controller);
      if (!disposed && !controller.signal.aborted) { const pending = new Set(state.pending); pending.delete(lock); publish({ ...state, pending }); if (!pending.size && reloadPending) { reloadPending = false; void load(); } }
    }
  }
  return { getSnapshot: () => state, subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }, load, mutate, invalidate() { blocked = true; ++epoch; loading?.abort(); for (const controller of mutations) controller.abort(); publish({ ...initial(), status: 'error', error: 'Sign in again to access your library.' }); }, resume() { if (blocked) { blocked = false; return true; } return false; }, dispose() { disposed = true; ++epoch; loading?.abort(); for (const controller of mutations) controller.abort(); listeners.clear(); } };
}
function restoreRow<T>(current: T[], before: T[], match: (row: T) => boolean): T[] {
  const item = before.find(match); if (!item || current.some(match)) return current;
  const position = before.indexOf(item), next = before.slice(position + 1).find(row => current.includes(row));
  const rows = [...current]; rows.splice(next ? rows.indexOf(next) : rows.length, 0, item); return rows;
}
