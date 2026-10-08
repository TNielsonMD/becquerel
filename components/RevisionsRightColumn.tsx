"use client";
import { useCallback, useEffect, useRef, useState, type ComponentProps, type CSSProperties } from 'react';
import { GripHorizontal } from 'lucide-react';
import { useWorkspaceMemory } from './WorkspaceMemory';
import { BecqiPanel } from './BecqiPanel';
import { ImpressionCard } from './ImpressionCard';
import { boundedImpressionHeight, impressionHeight, minimizedImpressionHeight, IMPRESSION_MIN, BECQI_MIN, SPLIT_DIVIDER, type ImpressionPresentation, type BecqiDisplayState } from '@/lib/ui/right-column';

export function RevisionsRightColumn({ impressionProps, becqiProps }: {
  impressionProps: ComponentProps<typeof ImpressionCard>;
  becqiProps: ComponentProps<typeof BecqiPanel>;
}) {
  const memory = useWorkspaceMemory();
  const [restored] = useState(() => memory?.read<{mode: ImpressionPresentation; ratio: number | null; displayState: BecqiDisplayState; compactMode: ImpressionPresentation}>(becqiProps.userId, 'right-column'));
  const [mode, setMode] = useState<ImpressionPresentation>(restored?.mode ?? 'compact');
  const [ratio, setRatio] = useState<number | null>(restored?.ratio ?? null);
  const [displayState, setDisplayState] = useState<BecqiDisplayState>(restored?.displayState ?? 'minimized');
  const [compactMode, setCompactMode] = useState<ImpressionPresentation>(restored?.compactMode ?? 'compact');
  useEffect(() => { memory?.write(becqiProps.userId, 'right-column', { mode, ratio, displayState, compactMode }); }, [memory, becqiProps.userId, mode, ratio, displayState, compactMode]);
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
  return <section id="impression-workspace" ref={column} className={`impression-column adaptive-right-column becqi-${displayState} ${focused ? 'becqi-focused' : ''} impression-${presentation}`}
    style={{ '--impression-size': `${size}px` } as CSSProperties} aria-label="Impression and Becqi workspace" onKeyDown={event => { if (focused && event.key === "Escape") { event.stopPropagation(); changeDisplay("open"); } }}>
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
    <BecqiPanel {...becqiProps} displayState={displayState} onDisplayChange={changeDisplay}/>
  </section>;
}
