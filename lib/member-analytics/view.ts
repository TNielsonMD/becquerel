'use client';
import { useEffect, useRef } from 'react';
import { useInteractionTracking } from '../supporting/browser-hooks';
// Record a generated result actually entering the viewport, once per result object.
export function useAnalyticsView(action:'edits_view'|'impression_view',content:unknown,enabled:boolean) {
 const trackInteraction=useInteractionTracking();
 const ref=useRef<HTMLElement>(null);
 useEffect(()=>{const element=ref.current;if(!enabled||!element)return;const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){trackInteraction(action);observer.disconnect();}},{threshold:0.25});observer.observe(element);return()=>observer.disconnect();},[action,content,enabled,trackInteraction]);
 return ref;
}
