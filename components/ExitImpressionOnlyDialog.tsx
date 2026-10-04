"use client";

import { useEffect, useRef } from "react";

export function ExitImpressionOnlyDialog({ feature, onCancel, onContinue }: { feature: string; onCancel: () => void; onContinue: () => void }) {
  const dialog = useRef<HTMLDivElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => { cancel.current?.focus(); }, []);
  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === "Escape") { event.preventDefault(); onCancel(); return; }
    if (event.key !== "Tab") return;
    const focusable = [...(dialog.current?.querySelectorAll<HTMLElement>("button:not([disabled])") ?? [])];
    if (!focusable.length) return;
    const first = focusable[0]; const last = focusable.at(-1)!;
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }
  return <div className="confirmation-backdrop" onMouseDown={event => event.target === event.currentTarget && onCancel()}>
    <div ref={dialog} className="confirmation-dialog" role="dialog" aria-modal="true" aria-labelledby="exit-impression-title" aria-describedby="exit-impression-description" onKeyDown={onKeyDown}>
      <h2 id="exit-impression-title">Exit Impression Only?</h2>
      <p id="exit-impression-description">Enabling {feature} will return Becquerel to Full Review mode.</p>
      <div className="confirmation-actions"><button ref={cancel} type="button" className="secondary-button" onClick={onCancel}>Cancel</button><button type="button" className="primary-button" onClick={onContinue}>Continue</button></div>
    </div>
  </div>;
}
