import React, { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BecquerelApp } from '../../../components/BecquerelApp';
import { WorkspaceMemory } from '../../../components/WorkspaceMemory';
import { DEFAULT_TYPOGRAPHY } from '../../../lib/types';
import { navigate } from './navigation';
import { setIdentity } from './session';
function Fixture() {
 const [user,setUser]=useState('00000000-0000-4000-8000-000000000001'),[evidence,setEvidence]=useState('Not collected');
 const identity=(id:string)=>{setIdentity(id);if(id)setUser(id);};
 return <><aside style={{padding:12,border:'3px solid navy'}}><h1>Isolated Learn browser verification</h1><p>Synthetic identity/provider/database. Actual browser fetch and React workspace.</p>
 <button onClick={()=>navigate('/revisions?tab=learn&topic=cirrhosis')}>Seeded link</button><button onClick={()=>navigate('/revisions?tab=learn&topic=browser_missing_topic')}>Missing link</button><button onClick={()=>navigate('/revisions?tab=learn&topic=tips')}>New topic link</button><button onClick={()=>navigate('/revisions?tab=learn&topic=invalid123')}>Invalid link</button><button onClick={()=>navigate('/revisions?tab=revisions')}>Revisions link</button>
 <button onClick={()=>void fetch('/__hold',{method:'POST'})}>Hold provider</button><button onClick={()=>void fetch('/__release',{method:'POST'})}>Release provider</button><button onClick={()=>identity('')}>Synthetic sign out</button><button onClick={()=>identity('00000000-0000-4000-8000-000000000002')}>Synthetic user B</button><button onClick={()=>identity('00000000-0000-4000-8000-000000000001')}>Synthetic user A</button>
 <button onClick={()=>void fetch('/__evidence').then(r=>r.json()).then(v=>setEvidence(JSON.stringify(v)))}>Network evidence</button><pre id="evidence">{evidence}</pre></aside>
 <WorkspaceMemory><BecquerelApp userId={user} displayName="Synthetic Member" initialTheme="light" initialOptions={{secondLook:true,majorEditsOnly:true}} initialLearnEnabled={true} initialReviewMode="full" initialTypography={DEFAULT_TYPOGRAPHY} initialActiveTab="learn" initialSavedTopics={[]} initialSavedArticles={[]}/></WorkspaceMemory></>;
}
createRoot(document.getElementById('root')!).render(<StrictMode><Fixture/></StrictMode>);
