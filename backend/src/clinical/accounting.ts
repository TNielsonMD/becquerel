import type { ServerResponse } from 'node:http';
import type { Diagnostics } from '../http';

// Every task joins the existing application work set; no detached queue or Next lifecycle.
export function afterResponseScheduler(response: ServerResponse, track: <T>(work: Promise<T>) => Promise<T>, diagnostic: Diagnostics) {
  const ended = new Promise<void>(resolve => {
    const done = () => { response.off('finish', done); response.off('close', done); resolve(); };
    if (response.writableFinished || response.destroyed) done();
    else { response.once('finish', done); response.once('close', done); }
  });
  let scheduled = false;
  return (work: () => Promise<void>) => {
    if (scheduled) throw new Error('Only one accounting task per request.');
    scheduled = true;
    track(ended.then(work).catch(() => { diagnostic({ event: 'request_failed', code: 'accounting_failed' }); }));
  };
}
