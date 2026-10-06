import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
export async function saveCatalogArticle(userId: string, articleId: string, db = createAdminClient()) {
  const { data: article, error: lookupError } = await db.from('radiographics_articles').select('id').eq('id', articleId).maybeSingle();
  if (lookupError || !article) throw new Error('Catalog article was not found.');
  const { error } = await db.from('saved_articles').upsert({ user_id: userId, source_type: 'radiographics', source_id: articleId, radiographics_article_id: articleId,
    external_title: null, external_summary: null, external_publication_year: null, external_url: null }, { onConflict: 'user_id,source_type,source_id' });
  if (error) throw new Error('Catalog article could not be saved.');
}
