import 'server-only';
import { resourceLink } from '../security/resource-link';
import { z } from 'zod';
import { createAdminClient } from '../supabase/admin';
import { normalizeTopicKey } from '../learn/topicKeys';
import { getCanonicalTopics } from '../learn/topicRepository';
import { resolvePubMedPaper } from '../becqi/resources';
import { saveCatalogArticle } from './save-catalog-article';

export type SavedCollection = 'topics' | 'articles' | 'library';
const topicKey = z.object({ topicKey: z.string().min(1).max(120) }).strict();
const topicSave = topicKey.extend({ title: z.string().trim().min(2).max(160), description: z.string().trim().min(2).max(600), iconKey: z.string().trim().max(80).nullable().optional() }).strict();
const articleKey = z.object({ sourceType: z.enum(['radiographics', 'radiopaedia', 'acr', 'paper']), sourceId: z.string().min(1).max(500) }).strict();
const articleSave = articleKey.extend({ title: z.string().trim().min(2).max(500), summary: z.string().trim().max(2000).nullable().optional(), publicationYear: z.number().int().min(1900).max(2200).nullable().optional(), url: z.string().url().max(2000) }).strict();
// Accept bounded legacy catalog metadata, but never persist it. Unlike the legacy
// projection, the new HTTP boundary rejects unknown/identity-bearing fields.
const catalogSave = articleSave.partial({ title: true, url: true }).extend({ sourceType: z.literal('radiographics') }).strict();
export const libraryTopicColumns = 'id,topic_key,title,description,icon_key,source,saved_at';
export const libraryArticleColumns = 'id,source_type,source_id,external_title,external_summary,external_publication_year,external_url,external_doi,external_journal,created_at,radiographics_articles(id,title,generated_summary,publication_year,rsna_url)';

/** userId must originate exclusively from the bearer-authorized request context. */
export async function savedResources(collection: SavedCollection, method: string, raw: unknown, userId: string, signal: AbortSignal): Promise<Response> {
  const db = createAdminClient(signal);
  const check = () => signal.throwIfAborted();
  const failure = collection === 'topics' ? `Topic could not be ${method === 'DELETE' ? 'removed' : 'saved'}.` : `Article could not be ${method === 'DELETE' ? 'removed' : 'saved'}.`;
  try {
    check();
    if (method === 'GET') {
      if (collection === 'library') {
        const [topics, articles] = await Promise.all([
          db.from('saved_topics').select(libraryTopicColumns).eq('user_id', userId).order('saved_at', { ascending: false }),
          db.from('saved_articles').select(libraryArticleColumns).eq('user_id', userId).order('created_at', { ascending: false }),
        ]);
        check(); if (topics.error || articles.error) throw new Error();
        return Response.json({ topics: topics.data ?? [], articles: articles.data ?? [] });
      }
      if (collection === 'topics') {
        const result = await db.from('saved_topics').select('topic_key,title,description,icon_key,saved_at').eq('user_id', userId);
        check(); if (result.error) throw new Error();
        return Response.json({ topicKeys: (result.data ?? []).map(row => row.topic_key), topics: result.data ?? [] });
      }
      const result = await db.from('saved_articles').select('source_type,source_id').eq('user_id', userId);
      check(); if (result.error) throw new Error();
      return Response.json({ articleKeys: (result.data ?? []).map(row => `${row.source_type}:${row.source_id}`) });
    }
    if (collection === 'topics') {
      if (method === 'DELETE') {
        const input = topicKey.parse(raw);
        const result = await db.from('saved_topics').delete().eq('user_id', userId).eq('topic_key', normalizeTopicKey(input.topicKey));
        check(); if (result.error) throw new Error();
      } else {
        const becqi = (raw as { source?: unknown } | null)?.source === 'becqi';
        let input: z.infer<typeof topicSave>;
        if (becqi) {
          const ref = topicKey.extend({ source: z.literal('becqi') }).strict().parse(raw);
          const topics = await getCanonicalTopics([ref.topicKey], signal); check();
          const topic = topics.found.get(normalizeTopicKey(ref.topicKey));
          if (!topic) throw new Error();
          input = { topicKey: topic.topicKey, title: topic.title, description: (topic.imagingPearls[0] ?? topic.boardPearl ?? 'Saved radiology learning topic.').slice(0, 600), iconKey: null };
        } else input = topicSave.parse(raw);
        check();
        const result = await db.from('saved_topics').upsert({ user_id: userId, topic_key: normalizeTopicKey(input.topicKey), title: input.title, description: input.description, icon_key: input.iconKey ?? null, source: becqi ? 'becqi' : 'learn', updated_at: new Date().toISOString() }, { onConflict: 'user_id,topic_key' });
        check(); if (result.error) throw new Error();
      }
    } else if (method === 'DELETE') {
      const input = articleKey.parse(raw);
      const result = await db.from('saved_articles').delete().eq('user_id', userId).eq('source_type', input.sourceType).eq('source_id', input.sourceId);
      check(); if (result.error) throw new Error();
    } else {
      const source = (raw as { sourceType?: unknown } | null)?.sourceType;
      if (source === 'radiographics') {
        const input = catalogSave.parse(raw); check();
        await saveCatalogArticle(userId, input.sourceId, db); check();
      } else {
        let input: z.infer<typeof articleSave>;
        let doi: string | null = null, journal: string | null = null;
        if (source === 'paper') {
          const ref = articleKey.parse(raw);
          const paper = await resolvePubMedPaper(ref.sourceId, signal); check();
          if (!paper?.url) throw new Error();
          input = { ...ref, title: paper.title, summary: null, publicationYear: paper.publicationYear ?? null, url: paper.url };
          doi = paper.doi ?? null; journal = paper.journal ?? null;
        } else input = articleSave.parse(raw);
        const canonical = resourceLink(input.url, input.sourceType, input.sourceType === 'paper' ? input.sourceId : undefined);
        if (!canonical) throw new Error();
        input = { ...input, url: canonical };
        check();
        const result = await db.from('saved_articles').upsert({ user_id: userId, source_type: input.sourceType, source_id: input.sourceId, radiographics_article_id: null, external_title: input.title, external_summary: input.summary ?? null, external_publication_year: input.publicationYear ?? null, external_url: input.url, ...(input.sourceType === 'paper' ? { external_doi: doi, external_journal: journal } : {}) }, { onConflict: 'user_id,source_type,source_id' });
        check(); if (result.error) throw new Error();
      }
    }
    return Response.json({ ok: true });
  } catch {
    check();
    return Response.json({ error: method === 'GET' ? collection === 'library' ? 'Library unavailable.' : `Saved ${collection} unavailable.` : failure }, { status: method === 'GET' ? 500 : 400 });
  }
}
