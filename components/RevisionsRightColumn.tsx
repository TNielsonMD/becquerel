"use client";
import { useCallback, useEffect, useRef, useState, type ComponentProps, type CSSProperties } from 'react';
import { GripHorizontal } from 'lucide-react';
import { BecqiPanel } from './BecqiPanel';
import { ImpressionCard } from './ImpressionCard';
import { boundedImpressionHeight, impressionHeight, minimizedImpressionHeight, IMPRESSION_MIN, BECQI_MIN, SPLIT_DIVIDER, type ImpressionPresentation, type BecqiDisplayState } from '@/lib/ui/right-column';

export function RevisionsRightColumn({ impressionProps, becqiProps, active = true }: {
  active?: boolean;
  impressionProps: ComponentProps<typeof ImpressionCard>;
  becqiProps: ComponentProps<typeof BecqiPanel>;
}) {
  const [mode, setMode] = useState<ImpressionPresentation>('compact');
  const [ratio, setRatio] = useState<number | null>(null);
  const [displayState, setDisplayState] = useState<BecqiDisplayState>('minimized');
  const [compactMode, setCompactMode] = useState<ImpressionPresentation>('compact');
  const [viewEpoch, setViewEpoch] = useState(0);
  useEffect(() => {
    function leaveView() { setDisplayState('minimized'); setCompactMode('compact'); setViewEpoch(value => value + 1); }
    if (!active) leaveView();
    const hidden = () => { if (document.visibilityState === 'hidden') leaveView(); };
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('pagehide', leaveView);
    return () => { document.removeEventListener('visibilitychange', hidden); window.removeEventListener('pagehide', leaveView); };
  }, [active]);
  const changeDisplay = useCallback((next: BecqiDisplayState) => {
    if (next === 'minimized') setCompactMode('compact');
    setDisplayState(next);
  }, []);
  const [height, setHeight] = useState(700);
  const column = useRef<HTMLElement>(null);
  const drag = useRef<{ top: number; height: number } | null>(null);
  useEffect(() => {
    const element = column.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setHeight(entry.contentRect.height));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const focused = displayState === 'focus', minimized = displayState === 'minimized';
  const presentation = focused ? 'collapsed' : minimized ? compactMode : mode;
  const size = minimized ? minimizedImpressionHeight(height, presentation) : impressionHeight(height, presentation, ratio);
  function changePresentation(next: ImpressionPresentation) {
    if (minimized) setCompactMode(next);
    else { setDisplayState('open'); setMode(next); setRatio(null); }
  }
  function resize(pixels: number, available = height) {
    setRatio(boundedImpressionHeight(pixels, available) / available);
  }
  return <section ref={column} className={`impression-column adaptive-right-column becqi-${displayState} ${focused ? 'becqi-focused' : ''} impression-${presentation}`}
    style={{ '--impression-size': `${size}px` } as CSSProperties} aria-label="Impression and Becqi workspace">
    <ImpressionCard {...impressionProps} presentation={presentation} onPresentationChange={changePresentation}/>
    <div className="right-column-divider" role="separator" aria-label="Resize Impression and Becqi" aria-orientation="horizontal"
      aria-hidden={presentation === 'collapsed' || minimized}
      aria-controls="impression-content" aria-valuemin={IMPRESSION_MIN} aria-valuemax={Math.max(IMPRESSION_MIN, height - BECQI_MIN - SPLIT_DIVIDER)}
      aria-valuenow={Math.round(size)} aria-valuetext={`${Math.round(size)} pixels for Impression`} tabIndex={presentation === 'collapsed' || minimized ? -1 : 0}
      onPointerDown={event => {
        if (presentation === 'collapsed' || minimized || event.button !== 0 || !column.current) return;
        const rect = column.current.getBoundingClientRect(); drag.current = { top: rect.top, height: rect.height };
        event.currentTarget.setPointerCapture(event.pointerId); event.preventDefault();
      }}
      onPointerMove={event => { if (drag.current) resize(event.clientY - drag.current.top - SPLIT_DIVIDER / 2, drag.current.height); }}
      onPointerUp={event => { drag.current = null; if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); }}
      onPointerCancel={() => { drag.current = null; }} onLostPointerCapture={() => { drag.current = null; }}
      onKeyDown={event => {
        const target = event.key === 'ArrowUp' ? size - 24 : event.key === 'ArrowDown' ? size + 24 : event.key === 'Home' ? IMPRESSION_MIN : event.key === 'End' ? height : null;
        if (target !== null) { event.preventDefault(); resize(target); }
      }}><GripHorizontal size={18} aria-hidden="true"/></div>
    {active && <BecqiPanel key={viewEpoch} {...becqiProps} displayState={displayState} onDisplayChange={changeDisplay}/>}
  </section>;
}
