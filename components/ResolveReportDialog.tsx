"use client";
import { useEffect, useRef, useState } from 'react';
import { hasAdvisoryLanguage } from '@/lib/ui/report-application';

export function ResolveReportDialog({ title, original, advice, onCancel, onConfirm }: {
  title: string; original: string; advice: string; onCancel: () => void; onConfirm: (wording: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [wording, setWording] = useState('');
  const invalid = hasAdvisoryLanguage(wording);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.showModal();
    return () => { dialog.current?.close(); previous?.focus(); };
  }, []);
  return <dialog ref={dialog} className="resolution-dialog" aria-labelledby="resolve-title" aria-describedby="resolve-description" onCancel={e => { e.preventDefault(); onCancel(); }}>
    <h2 id="resolve-title">{title}</h2>
    <p id="resolve-description">Confirm the finding against the images or source information, then enter the final wording. Advice below will not be inserted into your report.</p>
    <div className="resolution-reference"><strong>Text being replaced</strong><p>{original}</p><strong>Review guidance</strong><p>{advice}</p></div>
    <label htmlFor="resolved-wording">Confirmed report wording</label>
    <textarea id="resolved-wording" autoFocus rows={5} value={wording} onChange={e => setWording(e.target.value)} aria-describedby={invalid ? 'resolve-error' : undefined}/>
    {invalid && <p id="resolve-error" role="alert">Enter final report wording, without instructions, placeholders, or unresolved alternatives.</p>}
    <div className="confirmation-actions"><button type="button" className="secondary-button" onClick={onCancel}>Cancel</button><button type="button" className="primary-button" disabled={!wording.trim() || invalid} onClick={() => onConfirm(wording.trim())}>Apply confirmed wording</button></div>
  </dialog>;
}
