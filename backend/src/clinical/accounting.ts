import type { ServerResponse } from 'node:http';
import type { Diagnostics } from '../http';

// Every task joins the existing application work set; no detached queue or Next lifecycle.
export function afterResponseScheduler(response: ServerResponse, track: <T>(work: Promise<T>) => Promise<T>, diagnostic: Diagnostics, signal?: AbortSignal) {
  const ended = new Promise<void>(resolve => {
    const done = () => { response.off('finish', done); response.off('close', done); signal?.removeEventListener('abort', done); resolve(); };
    if (response.writableFinished || response.destroyed || signal?.aborted) done();
    else { response.once('finish', done); response.once('close', done); signal?.addEventListener('abort', done, { once: true }); }
  });
  let scheduled = false;
  return (work: () => Promise<void>) => {
    if (scheduled) throw new Error('Only one accounting task per request.');
    scheduled = true;
    track(ended.then(work).catch(() => { diagnostic({ event: 'request_failed', code: 'accounting_failed' }); }));
  };
}

// Match the existing member_api_requests CHECK; transport reasons are not DB categories.
export function cancellationCategory(reason: unknown): 'interrupted' | 'timeout' | 'unavailable' {
  if (reason === 'server_shutdown') return 'unavailable';
  if (reason === 'review_timeout' || reason === 'impression_timeout' || reason === 'learn_timeout') return 'timeout';
  return 'interrupted';
}
