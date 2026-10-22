import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {BecqiMarkdown} from '../../../components/BecqiMarkdown';
import {BecqiPanel} from '../../../components/BecqiPanel';
import {LearnPane} from '../../../components/LearnPane';
import {ProfileLibrary} from '../../../components/ProfileLibrary';
import {WorkspaceMemory,useWorkspaceMemory} from '../../../components/WorkspaceMemory';
import {SupportingUserProvider} from '../../../lib/supporting/browser-hooks';
import {SavedResourcesProvider} from '../../../lib/library/use-saved-resources';
import {freshSession} from '../../../lib/becqi/session';
import {requestResource} from '../../../lib/library/browser-transport';
import {DEFAULT_TYPOGRAPHY} from '../../../lib/types';
const user='00000000-0000-4000-8000-000000000001',marker='security_case_sentinel';
export const refs=[
 {source:'radiopaedia',url:'https://radiopaedia.org/articles/renal-cell-carcinoma?context='+marker,title:'Radiopaedia reference'},
 {source:'radiographics',url:'https://pubs.rsna.org/doi/full/10.1148/rg.230022?context='+marker,title:'RadioGraphics reference'},
 {source:'acr',url:'https://acsearch.acr.org/list/TopicNarrativePdf?topicId=72&context='+marker,title:'ACR reference'},
];
const preferences={theme:'light',options:{secondLook:true,majorEditsOnly:true},learnEnabled:true,reviewMode:'full',typography:DEFAULT_TYPOGRAPHY} as any;
function SeededBecqi(){const memory=useWorkspaceMemory();useState(()=>memory?.write(user,'becqi',{...freshSession(),messages:[{id:'synthetic',role:'assistant',content:'Reference recommendations',status:'complete',createdAt:'2026-10-22',resources:[{id:'10000000-0000-4000-8000-000000000005',type:'radiographics_article',title:'Becqi catalog reference',url:refs[1].url,relevanceScore:1,canonicalConceptKeys:[],matchedConcepts:[],saveable:true}],sources:[{title:'Becqi PubMed paper',url:'https://pubmed.ncbi.nlm.nih.gov/12345678/?context='+marker,librarySource:'paper',sourceId:'12345678'},{title:'Unverified website',url:'https://unapproved.invalid/'+marker,sourceType:'website'}]}]}));return <BecqiPanel userId={user} reviewMode="full" caseContext={null} displayState="open"/>;}
function Fixture(){const [kind,setKind]=useState('learn');(window as any).securityUI={mount:setKind};return <><aside>{['learn','becqi','library','markdown'].map(k=><button key={k} onClick={()=>setKind(k)}>{k}</button>)}</aside>{kind==='library'?<ProfileLibrary displayName="Synthetic Member" userId={user} preferences={preferences}/>:kind==='markdown'?<BecqiMarkdown content={`[Untrusted citation](https://unapproved.invalid/?context=${marker}) [Unverified DOI](https://doi.org/10.1000/${marker})`}/>:<SupportingUserProvider userId={user}><SavedResourcesProvider userId={user}>{kind==='becqi'?<SeededBecqi/>:<LearnPane learn={{topics:[{id:'topic',topicKey:'renal_mass',title:'Topic',associations:[],imagingPearls:[],mimics:[],managementImplications:[],boardPearl:'Teaching pearl',references:[]}],cache:{hits:1,misses:0},suggestedReading:[...refs,{source:'radiographics',title:'Unsafe reference',url:'https://unapproved.invalid/'+marker}].map((r,i)=>({id:'ref'+i,saveKey:'ref'+i,sourceLabel:r.source,title:r.title,source:r.source,url:r.url,summary:null,abstractExcerpt:null,publicationYear:2026,matchedTopicKey:'renal_mass',matchedTopicTitle:'Topic'})) as any}} loading={false} hasReview hasTopics savedTopics={new Set()} savedArticles={new Set()} onToggleTopic={()=>{}} onToggleArticle={r=>{void requestResource('articles','POST',{sourceType:r.source,sourceId:r.id,title:r.title,summary:null,publicationYear:2026,url:r.url},new AbortController().signal,user);}}/>}</SavedResourcesProvider></SupportingUserProvider>}</>;}
createRoot(document.getElementById('root')!).render(<WorkspaceMemory><Fixture/></WorkspaceMemory>);
