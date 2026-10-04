'use client';
export function trackInteraction(action: 'learn_open' | 'edits_view' | 'impression_view' | 'impression_copy' | 'mode_full' | 'mode_impression' | 'second_look_rating_edit' | 'edit_apply' | 'impression_apply', exposureId?: string, topicKey?: string) {
  void fetch('/api/analytics/events', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({id:crypto.randomUUID(),action,...(exposureId?{exposureId}:{}),...(topicKey?{topicKey}:{})}),keepalive:true }).catch(()=>{});
}
