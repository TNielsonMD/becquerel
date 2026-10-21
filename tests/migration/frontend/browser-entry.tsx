import React, { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BecquerelApp } from '../../../components/BecquerelApp';
import { WorkspaceMemory } from '../../../components/WorkspaceMemory';
import { DEFAULT_TYPOGRAPHY } from '../../../lib/types';
import { ProfileWorkspace } from '../../../components/ProfileWorkspace';
import { usePathname, navigate } from './navigation';
import { setIdentity } from './session';
function Fixture() {
 const pathname = usePathname();
 const [user,setUser]=useState('00000000-0000-4000-8000-000000000001'),[evidence,setEvidence]=useState('Not collected');
 const identity=(id:string)=>{setIdentity(id);if(id)setUser(id);};
 return <><aside style={{padding:12,border:'3px solid navy'}}><h1>Isolated Learn browser verification</h1><p>Synthetic identity/provider/database. Actual browser fetch and React workspace.</p>
 <button onClick={()=>navigate('/profile/library')}>Library fixture</button><button onClick={()=>navigate('/profile/settings')}>Settings fixture</button><button onClick={()=>void fetch('/__fail-library')}>Fail library fixture</button><button onClick={()=>void fetch('/__recover-library')}>Recover library fixture</button><button onClick={()=>navigate('/revisions?tab=learn&topic=cirrhosis')}>Seeded link</button><button onClick={()=>navigate('/revisions?tab=learn&topic=browser_missing_topic')}>Missing link</button><button onClick={()=>navigate('/revisions?tab=learn&topic=tips')}>New topic link</button><button onClick={()=>navigate('/revisions?tab=learn&topic=invalid123')}>Invalid link</button><button onClick={()=>navigate('/revisions?tab=revisions')}>Revisions link</button>
 <button onClick={()=>void fetch('/__hold',{method:'POST'})}>Hold provider</button><button onClick={()=>void fetch('/__release',{method:'POST'})}>Release provider</button><button onClick={()=>identity('')}>Synthetic sign out</button><button onClick={()=>identity('00000000-0000-4000-8000-000000000002')}>Synthetic user B</button><button onClick={()=>identity('00000000-0000-4000-8000-000000000001')}>Synthetic user A</button>
 <button onClick={()=>void fetch('/__evidence').then(r=>r.json()).then(v=>setEvidence(JSON.stringify(v)))}>Network evidence</button><pre id="evidence">{evidence}</pre></aside>
 <WorkspaceMemory>{pathname.startsWith('/profile') ? <ProfileWorkspace userId={user} displayName="Synthetic Member" email="member@example.invalid" authenticationMethod="Google" initialPreferences={{theme:"light",options:{secondLook:true,majorEditsOnly:true},learnEnabled:true,reviewMode:"full",typography:DEFAULT_TYPOGRAPHY}} /> : <BecquerelApp userId={user} displayName="Synthetic Member" initialTheme="light" initialOptions={{secondLook:true,majorEditsOnly:true}} initialLearnEnabled={true} initialReviewMode="full" initialTypography={DEFAULT_TYPOGRAPHY} initialActiveTab="learn"/>}</WorkspaceMemory></>;
}
createRoot(document.getElementById('root')!).render(<StrictMode><Fixture/></StrictMode>);
