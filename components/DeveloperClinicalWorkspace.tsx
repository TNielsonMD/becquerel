'use client';
import { usePrivateView } from './PrivateNavigation';
import { useEffect, useState } from 'react';
import { usePrivilegedSession } from '@/lib/developer-database/browser-session';
import type { Section } from '@/lib/developer-database/navigation';
import { DeveloperDatabase } from './DeveloperDatabase';
import { SecondLookCorpusReview } from './SecondLookCorpusReview';
export function DeveloperClinicalWorkspace({ section }: { section: Section }) {
  const { query } = usePrivateView(`/developer/database/${section}`);
  const session = usePrivilegedSession();
  const [data, setData] = useState<any>(null), [details, setDetails] = useState<any>(null), [error, setError] = useState(''), [attempt, setAttempt] = useState(0);
  const key = JSON.stringify([session.owner, section, query]), [loadedKey, setLoadedKey] = useState('');
  useEffect(() => {
    let active = true; const controller = new AbortController(); setData(null); setDetails(null); setError(''); setLoadedKey('');
    if (session.blocked) return;
    void (async () => {
      if (section === 'second-look') { const response = await session.request('corpus', 'GET', undefined, controller.signal); if (!response.ok) throw new Error(); const result = await response.json(); if (active && !session.blocked) { setData(result); setLoadedKey(key); } return; }
      const result = await session.loadCatalog(attempt > 0 && !session.catalog?.catalog);
      if (!result.catalog) throw new Error('Catalog unavailable.');
      const id = typeof query.detail === 'string' ? query.detail : '';
      let full: any = null;
      if (id && (section === 'radiographics' || section === 'learn')) {
        try { const operation = section === 'radiographics' ? 'article' : 'topic'; const response = await session.request(operation, 'GET', operation === 'article' ? { id } : { key: id }, controller.signal); if (!response.ok) throw new Error(); full = await response.json(); }
        catch { if (session.blocked || controller.signal.aborted) return; full = { error: true }; }
      }
      if (active && !session.blocked) { setData(result); setDetails(full); setLoadedKey(key); }
    })().catch(() => { if (active && !controller.signal.aborted && !session.blocked) setError('Knowledge data is temporarily unavailable. Try again later.'); });
    return () => { active = false; controller.abort(); };
  }, [session, session.blocked, key, attempt]);
  if (session.blocked) return <main className="developer-members"><p role="alert">Access is unavailable. Sign in and verify your permissions.</p></main>;
  if (error) return <main className="developer-members"><p role="alert">{error}</p><button onClick={() => setAttempt(value => value + 1)}>Retry</button></main>;
  if (!data || loadedKey !== key) return <main className="developer-members"><p role="status">Loading knowledge data…</p></main>;
  if (section === 'second-look') return <SecondLookCorpusReview initialRows={data.rows} initialTaxonomy={data.taxonomy} coverageTarget={data.coverageTarget} />;
  return <DeveloperDatabase section={section} query={query} d={session.catalog?.catalog ?? data.catalog} canEditMappings={session.catalog?.canEditMappings ?? data.canEditMappings} details={details} />;
}
