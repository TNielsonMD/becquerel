'use client';
import {useState} from 'react';
import type {ConsoleData} from '@/lib/developer-console/types';
import {percentage,safeRatio} from '@/lib/developer-console/metrics';
export function StudyMix({study}:{study:ConsoleData['study']}) {
 const [dimension,setDimension]=useState('Modality');const rows=study.mix.filter(r=>r.dimension===dimension);
 return <><p className="analytics-muted">{study.reviews} historical reviews with structured Second Look metadata, counted once using the first exposure. This is a partial sample of all reviews. Context tags can overlap; percentages use the review count.</p><div className="analytics-controls"><label>Study dimension<select value={dimension} onChange={e=>setDimension(e.target.value)}>{['Modality','Body Region','Study Type','Context'].map(d=><option key={d}>{d}</option>)}</select></label></div>{rows.length?<div className="analytics-table-wrap"><table className="analytics-table"><thead><tr><th>{dimension}</th><th>Reviews</th><th>Share of classified reviews</th></tr></thead><tbody>{rows.map(r=><tr key={r.label}><td>{r.label.replaceAll('_',' ')}</td><td>{r.count}</td><td>{percentage(safeRatio(r.count,study.reviews))}</td></tr>)}</tbody></table></div>:<p>No recorded study classifications.</p>}</>;
}
