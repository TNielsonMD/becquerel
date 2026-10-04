'use client';
import { useState } from 'react';
import { dayKey, periodStart, DAY } from '@/lib/member-analytics/metrics';
type Point = { at: string; full: number; impression: number };
export function AnalyticsChart({points,now,trackingSince,cost=false,selectedRange,onRangeChange}:{points:Point[];now:string;trackingSince:string;cost?:boolean;selectedRange?:string;onRangeChange?:(range:string)=>void}) {
  const [localRange,setRange]=useState('30'); const range=selectedRange??localRange; const [grain,setGrain]=useState('daily');
  const end=new Date(dayKey(now)+'T12:00:00Z');
  const requestedStart=range==='all'?dayKey(trackingSince):periodStart(now,({'7':'Last 7 days','30':'Last 30 days','90':'Last 90 days','183':'Last 6 months','365':'Last 12 months'} as Record<string,string>)[range]);
  const start=new Date([requestedStart,dayKey(trackingSince)].sort().at(-1)!+'T12:00:00Z');
  function bucket(date:Date) { if(grain==='monthly') return date.toISOString().slice(0,7); if(grain==='weekly'){ const d=new Date(date);d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);return d.toISOString().slice(0,10); } return date.toISOString().slice(0,10); }
  const groups=new Map<string,{full:number;impression:number}>();
  for(let date=new Date(start);date<=end;date=new Date(date.getTime()+DAY)) groups.set(bucket(date),{full:0,impression:0});
  for(const p of points){ const date=new Date(dayKey(p.at)+'T12:00:00Z');if(date<start||date>end)continue;const key=bucket(date);const group=groups.get(key)!;group.full+=p.full;group.impression+=p.impression; }
  const entries=[...groups];const max=Math.max(cost?0.000001:1,...entries.map(([,v])=>v.full+v.impression));
  return <div><div className="analytics-controls"><label>Period <select value={range} onChange={e=>{setRange(e.target.value);onRangeChange?.(e.target.value);}}>{[['7','7 days'],['30','30 days'],['90','90 days'],['183','6 months'],['365','1 year'],['all','All recorded history']].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label><label>Group <select value={grain} onChange={e=>setGrain(e.target.value)}><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option></select></label><span><i className="chart-key full"/>Full Review <i className="chart-key impression"/>Impression Only</span></div>
  <p className="analytics-muted">Only activity since {dayKey(trackingSince)} is observable. Earlier dates are unavailable; the first week or month may be partial.</p>
  <div className="analytics-chart-scroll"><div className="analytics-bars" role="img" aria-label={cost?'Estimated cost over time':'Successful reviews over time'}>{entries.map(([date,v])=><div className="chart-column" key={date} tabIndex={0} title={`${date}: Full ${cost?'$':''}${v.full.toFixed(cost?4:0)}, Impression ${cost?'$':''}${v.impression.toFixed(cost?4:0)}`}><div className="chart-stack"><div className="bar impression" style={{height:`${v.impression/max*160}px`}}/><div className="bar full" style={{height:`${v.full/max*160}px`}}/></div><small>{date.slice(5)}</small></div>)}</div></div>
  <details><summary>View chart data</summary><div className="analytics-table-wrap"><table className="analytics-table"><thead><tr><th>Period</th><th>Full Review</th><th>Impression Only</th></tr></thead><tbody>{entries.map(([d,v])=><tr key={d}><td>{d}</td><td>{cost?'$':''}{v.full.toFixed(cost?4:0)}</td><td>{cost?'$':''}{v.impression.toFixed(cost?4:0)}</td></tr>)}</tbody></table></div></details>
  </div>;
}
