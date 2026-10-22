'use client';
import { useEffect, useState, useRef } from 'react';
import { usePrivateView, PrivateViewProvider } from './PrivateNavigation';
import Link from 'next/link';
import { usePrivilegedSession } from '@/lib/developer-database/browser-session';
import type { AnalyticsData } from '@/lib/member-analytics/types';
import type { ConsoleData, ConsoleFilters } from '@/lib/developer-console/types';
import { MemberAnalyticsList } from './MemberAnalyticsList';
import { MemberAnalytics } from './MemberAnalytics';
import { DeveloperAnalytics } from './DeveloperAnalytics';
import { DeveloperCosts } from './DeveloperCosts';
import { DeveloperSystem } from './DeveloperSystem';
import { ConsoleShell } from './DeveloperConsoleShared';

type Kind = 'members'|'member'|'analytics'|'costs'|'system';
type Props = { kind: Kind; memberId?: string; query?: Record<string,string|string[]|undefined>; refreshKey?: string; deployment?: {environment:string;commit:string|null} };
type Result = {data: AnalyticsData;memberId:string|null}|{data:ConsoleData;filters:ConsoleFilters};
const titles = {members:'Member usage overview',member:'Member insights',analytics:'Analytics',costs:'Costs',system:'System'};
const descriptions = {analytics:'Product usage and retention',costs:'Usage spend and unit economics',system:'Health, latency and failures'};
export function DeveloperAnalyticsWorkspace({kind,memberId,refreshKey,deployment}: Props) {
 const view = usePrivateView(`/developer/${kind}`), query = view.query;
 const session = usePrivilegedSession(), [retry,setRetry] = useState(0);
 const key = JSON.stringify([session.owner,kind,memberId,query,refreshKey,retry]);
 const latestKey=useRef(key);latestKey.current=key;
 const alive=useRef(false);useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 const [state,setState] = useState<{key:string;value?:Result;error?:string;missing?:boolean}>();
 useEffect(() => {
  if (session.blocked) return;
  const controller = new AbortController(); let active = true;
  setState({key});
  void (async () => {
   try {
    const isMember = kind === 'members' || kind === 'member';
    // Only existing filter names are forwarded; ambiguous values fail closed.
    const response = await session.request(isMember?'memberAnalytics':'console','GET',isMember?(memberId?{memberId}:{}):{...query,kind},controller.signal);
    if (!response.ok) { if(response.status===404){if(active)setState({key,missing:true});return;} throw new Error(); }
    const value: Result = await response.json();
    if (!value.data || (isMember ? !Array.isArray((value.data as AnalyticsData).members) : !('filters' in value))) throw new Error();
    if (active && !controller.signal.aborted) setState({key,value});
   } catch { if(active && !controller.signal.aborted)setState({key,error:'Analytics data is temporarily unavailable. No values have been substituted.'}); }
  })();
  return () => { active=false;controller.abort(); };
 // key includes all request inputs by value; unrelated parent renders must not reload history.
 },[key,session,session.blocked]);
 async function refreshPricingAnalytics(){
  const response=await session.request('memberAnalytics','GET',{});
  if(!response.ok)throw new Error('Analytics unavailable.');
  const value=await response.json();if(!value.data||!Array.isArray(value.data.members)||value.data.warnings?.length)throw new Error('Analytics incomplete.');
  if(!alive.current||session.blocked||latestKey.current!==key)throw new Error('Analytics scope changed.');
  setState({key,value});
 }
 if(session.blocked)return <section role="alert">Developer analytics are unavailable. Sign in with an authorized developer account.</section>;
 const current = state?.key === key ? state : undefined;
 const controls = <button type="button" onClick={()=>setRetry(n=>n+1)}>Refresh analytics</button>;
 if(current?.missing)return <main><h1>Member not found</h1><Link href="/developer/members">← All members</Link></main>;
 if(!current?.value)return <section aria-busy={!current?.error}><h1>{titles[kind]}</h1><p role={current?.error?'alert':'status'}>{current?.error??'Loading analytics…'}</p>{current?.error&&controls}</section>;
 const value=current.value;
 if(kind==='members')return <>{controls}<MemberAnalyticsList data={value.data as AnalyticsData} onPricingRefresh={refreshPricingAnalytics}/></>;
 if(kind==='member'){
  const data=value.data as AnalyticsData,member=data.members.find(m=>m.id===memberId);
  return member?<>{controls}<MemberAnalytics key={key} data={data} member={member}/></>:<p>Member not found.</p>;
 }
 const {data,filters}=value as {data:ConsoleData;filters:ConsoleFilters};
 return <PrivateViewProvider value={view}>{view.history}<ConsoleShell title={titles[kind]} description={descriptions[kind]} data={data}>{controls}{kind==='analytics'?<DeveloperAnalytics data={data} filters={filters}/>:kind==='costs'?<DeveloperCosts data={data} filters={filters}/>:<DeveloperSystem data={data} filters={filters} deployment={deployment??{environment:'unknown',commit:null}}/>}</ConsoleShell></PrivateViewProvider>;
}
