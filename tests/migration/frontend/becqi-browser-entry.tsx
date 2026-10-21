import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {BecqiPanel} from '../../../components/BecqiPanel';
import {WorkspaceMemory} from '../../../components/WorkspaceMemory';
import {SavedResourcesProvider} from '../../../lib/library/use-saved-resources';
import {setIdentity} from './session';
function Fixture(){const [owner,setOwner]=useState('00000000-0000-4000-8000-000000000001'),[caseId,setCase]=useState(''),[display,setDisplay]=useState<any>('open');return <><header><h1>Synthetic Becqi browser verification</h1>{['A','B',''].map(id=><button key={id} onClick={()=>setCase(id)}>Case {id||'none'}</button>)}<button onClick={()=>{const id='00000000-0000-4000-8000-000000000002';setIdentity(id);setOwner(id);}}>User B</button><button onClick={()=>setIdentity('')}>Sign out</button><button onClick={()=>void fetch('/__release')}>Release model</button></header><WorkspaceMemory><SavedResourcesProvider userId={owner}><BecqiPanel userId={owner} reviewMode="full" displayState={display} onDisplayChange={setDisplay} caseContext={caseId?{id:caseId==='A'?'10000000-0000-4000-8000-000000000001':'10000000-0000-4000-8000-000000000002',version:1,report:{original:'SYNTHETIC_CASE_'+caseId},metadata:{reviewMode:'full',createdAt:'2026-10-01T00:00:00Z',updatedAt:'2026-10-01T00:00:00Z'}}:null}/></SavedResourcesProvider></WorkspaceMemory></>;}
createRoot(document.getElementById('root')!).render(<Fixture/>);
