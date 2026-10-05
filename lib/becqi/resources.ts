import 'server-only';
import { getCanonicalTopics } from '@/lib/learn/topicRepository';
import { SEED_TOPICS } from '@/lib/learn/seedRepository';
import type { BecqiRequest } from './context';
import type { BecqiSource, BecqiTopic } from './types';

/** Public resource identifier only. This fetch never receives a question, report, or case. */
export async function resolvePubMedPaper(pmid: string): Promise<BecqiSource | null> {
  if (!/^\d{1,9}$/.test(pmid)) return null;
  try {
    const response = await fetch(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&id=${pmid}&retmode=json`, { signal: AbortSignal.timeout(4_000), cache: 'no-store' });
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
export async function becqiLibraryResources(input: BecqiRequest, answer: string): Promise<{ sources: BecqiSource[]; topics: BecqiTopic[] }> {
  // Existing canonical topic lookup only; never generate Learn content or save generated answers.
  const normalizedQuestion = input.message.toLowerCase().replace(/[^a-z0-9]+/g, ' ');
  const seedKeys = Object.values(SEED_TOPICS).filter(t => normalizedQuestion.includes(t.title.toLowerCase()) || normalizedQuestion.includes(t.topicKey.replaceAll('_', ' '))).map(t => t.topicKey);
  const keys = [...new Set([...seedKeys, ...(input.caseContext?.review?.topics?.map(t => t.topicKey) ?? [])])].slice(0, 4);
  const canonical = await getCanonicalTopics(keys);
  const topics = [...canonical.found.values()].map(t => ({ topicKey: t.topicKey, title: t.title }));
  // Only verified public metadata becomes a source card. No model-authored title is saved.
  const pmids = [...new Set([...`${input.message}\n${answer}`.matchAll(/https:\/\/pubmed\.ncbi\.nlm\.nih\.gov\/(\d{1,9})\/?/g)].map(m => m[1]))].slice(0, 3);
  const papers = await Promise.all(pmids.map(resolvePubMedPaper));
  return { topics, sources: papers.filter((p): p is BecqiSource => p !== null) };
}
