import 'server-only';
import type { BecqiSource } from './types';

/** Public resource identifier only. This fetch never receives a question, report, or case. */
export async function resolvePubMedPaper(pmid: string, signal?: AbortSignal): Promise<BecqiSource | null> {
  if (!/^\d{1,9}$/.test(pmid)) return null;
  try {
    const response = await fetch(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&id=${pmid}&retmode=json`, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(4_000)]) : AbortSignal.timeout(4_000), cache: 'no-store' });
    if (!response.ok) return null;
    const body = await response.json();
    const article = body?.result?.[pmid];
    if (typeof article?.title !== 'string' || !article.title.trim()) return null;
    const doi = Array.isArray(article.articleids) ? article.articleids.find((id: { idtype?: string }) => id.idtype === 'doi')?.value : undefined;
    const journal = typeof article.fulljournalname === 'string' ? article.fulljournalname.slice(0, 500) : undefined;
    const year = Number(String(article.pubdate ?? '').slice(0, 4));
    return { ...(journal ? { journal } : {}), ...(year >= 1900 && year <= 2200 ? { publicationYear: year } : {}), title: article.title.slice(0, 500), url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`, ...(typeof doi === 'string' ? { doi: doi.slice(0, 200) } : {}), sourceType: 'paper', librarySource: 'paper', sourceId: pmid };
  } catch { return null; }
}
