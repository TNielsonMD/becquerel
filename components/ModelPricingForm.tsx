 'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { usePrivilegedSession } from '@/lib/developer-database/browser-session';
import { PrivilegedTransportError } from '@/lib/developer-database/browser-transport';
export function ModelPricingForm({ onRefresh }: { onRefresh: () => Promise<void> }) {
 const session=usePrivilegedSession();
 const [notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[uncertain,setUncertain]=useState(false),[refreshed,setRefreshed]=useState(false),[confirmed,setConfirmed]=useState(false);
 const pending=useRef<AbortController|null>(null), mounted=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;pending.current?.abort();};},[session]);
 useEffect(()=>{if(session.blocked){pending.current?.abort();setNotice('');setBusy(false);setUncertain(false);setConfirmed(false);setRefreshed(false);}},[session.blocked]);
 async function verify(){
  if(pending.current||session.blocked)return;
  const controller=new AbortController();pending.current=controller;setBusy(true);
  try{await onRefresh();if(mounted.current&&!session.blocked&&!controller.signal.aborted)setRefreshed(true);}
  catch{if(mounted.current&&!session.blocked)setNotice('Analytics could not be refreshed. Verify saved history before another action.');}
  finally{if(pending.current===controller){pending.current=null;if(mounted.current)setBusy(false);}}
 }
 async function save(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(pending.current||session.blocked||(uncertain&&(!refreshed||!confirmed)))return;
  const fields=new FormData(event.currentTarget),controller=new AbortController();pending.current=controller;setBusy(true);setNotice('');
  const input={model:fields.get('model'),effectiveFrom:`${fields.get('date')}T00:00:00.000Z`,input:Number(fields.get('input')),cachedInput:Number(fields.get('cached')),output:Number(fields.get('output')),backfill:fields.get('backfill')==='on'};
  let saved=false;
  const current=()=>mounted.current&&!session.blocked&&!controller.signal.aborted&&pending.current===controller;
  try{
   const response=await session.request('modelPricing','POST',input,controller.signal);const result=await response.json();
   if(!current())return;
   if(!response.ok){setNotice(result.error);return;}
   saved=true;setUncertain(false);setRefreshed(false);setConfirmed(false);setNotice(`Price saved. ${result.updated} previously unpriced calls updated.`);
   try{await onRefresh();}catch{if(current())setNotice(`Price saved. ${result.updated} previously unpriced calls updated. Analytics refresh failed; use Refresh analytics.`);}
  }catch(error){if(current()){
   const unknown=error instanceof PrivilegedTransportError&&error.code==='uncertain';
   setUncertain(unknown);setRefreshed(false);setConfirmed(false);
   setNotice(unknown?'Pricing may have partially completed. Refresh analytics and check saved pricing history before another explicit action.':error instanceof PrivilegedTransportError?error.message:'Could not save pricing. Check the form and backend availability.');
  }}finally{if(pending.current===controller){pending.current=null;if(mounted.current&&!session.blocked)setBusy(false);}if(!saved&&controller.signal.aborted){/* Accepted mutations may still commit; no replay. */}}
 }
 return <details><summary>Configure model pricing</summary><p className="analytics-muted">Enter verified provider prices in USD per million tokens for the exact model name returned by the provider. Prices are versioned and never guessed. Effective dates start at midnight UTC. Existing priced calls retain their original rates.</p><form onSubmit={save}><div className="analytics-controls"><label>Exact model name<input name="model" required placeholder="Model returned by provider"/></label><label>Effective date · UTC<input name="date" type="date" required/></label><label>Input / million ($)<input name="input" type="number" min="0" step="any" required/></label><label>Cached input / million ($)<input name="cached" type="number" min="0" step="any" required/></label><label>Output / million ($)<input name="output" type="number" min="0" step="any" required/></label></div><label className="analytics-muted"><input name="backfill" type="checkbox" defaultChecked/> Calculate previously unpriced calls within this rate’s effective period</label><div className="analytics-controls"><button disabled={busy || session.blocked || (uncertain && (!refreshed || !confirmed))}>{busy?'Saving…':'Save price version'}</button></div><p role="status">{notice}</p>{uncertain&&<div role="alert"><p>The operation may have partially completed. Do not repeat the insert to resume a backfill. Check saved pricing history using the documented operator procedure.</p><button type="button" disabled={busy || session.blocked} onClick={()=>void verify()}>Refresh analytics to verify</button><label><input type="checkbox" disabled={!refreshed} checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> I checked saved pricing history and refreshed analytics. A new insert will not resume a partial backfill; I explicitly authorize another attempt.</label></div>}</form></details>;
}
