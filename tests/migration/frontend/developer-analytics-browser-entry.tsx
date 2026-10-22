import React,{StrictMode,useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {PrivilegedSessionProvider} from '../../../lib/developer-database/browser-session';
import {WorkspaceMemory} from '../../../components/WorkspaceMemory';
import {DeveloperAnalyticsWorkspace} from '../../../components/DeveloperAnalyticsWorkspace';
import {MemberManagement,type DeveloperMember} from '../../../components/MemberManagement';
import {usePathname,useSearchParams,navigate} from './navigation';
import {setIdentity} from './session';
function Fixture(){const pathname=usePathname(),query=useSearchParams(),[owner,setOwner]=useState('00000000-0000-4000-8000-000000000001'),[members,setMembers]=useState<DeveloperMember[]>([]),[evidence,setEvidence]=useState('');
useEffect(()=>{void fetch('/__members').then(r=>r.json()).then(setMembers);},[]);
const kind=pathname.split('/')[2]??'members',memberId=pathname.split('/')[3];
if(!members.length)return <p>Loading permitted administration…</p>;
return <><header><h1>Isolated developer analytics verification</h1>{['members','analytics','costs','system'].map(p=><button key={p} onClick={()=>navigate('/developer/'+p)}>{p}</button>)}<button onClick={()=>setIdentity('')}>Synthetic sign out</button><button onClick={()=>{const id='00000000-0000-4000-8000-000000000002';setIdentity(id);setOwner(id);}}>Synthetic user B</button><button onClick={()=>void fetch('/__control',{method:'POST'})}>Revoke developer A</button><button onClick={()=>void fetch('/__release')}>Release obsolete query</button><button onClick={()=>void fetch('/__fail')}>Fail next snapshot</button><button onClick={()=>void fetch('/__evidence').then(r=>r.text()).then(setEvidence)}>Network evidence</button><pre>{evidence}</pre></header><PrivilegedSessionProvider userId={owner}>{kind==='members'&&!memberId?<MemberManagement initialMembers={members} currentUserEmail="member0@example.invalid"><DeveloperAnalyticsWorkspace kind="members" refreshKey={JSON.stringify(members)}/></MemberManagement>:<DeveloperAnalyticsWorkspace kind={kind==='members'?'member':kind as any} memberId={memberId} deployment={{environment:'synthetic-frontend',commit:'synthetic'}}/>}</PrivilegedSessionProvider></>;}
createRoot(document.getElementById('root')!).render(<StrictMode><WorkspaceMemory><Fixture/></WorkspaceMemory></StrictMode>);
