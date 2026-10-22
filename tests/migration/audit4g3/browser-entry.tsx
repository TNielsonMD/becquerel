import React from 'react';
import {createRoot} from 'react-dom/client';
import {BecquerelApp} from '../../../components/BecquerelApp';
import {WorkspaceMemory} from '../../../components/WorkspaceMemory';
import {ProfileLibrary} from '../../../components/ProfileLibrary';
import {LearnPane} from '../../../components/LearnPane';
import {DeveloperDatabase} from '../../../components/DeveloperDatabase';
import {BecqiMarkdown} from '../../../components/BecqiMarkdown';
import {GoogleLoginButton} from '../../../components/GoogleLoginButton';
import {PrivilegedSessionProvider} from '../../../lib/developer-database/browser-session';
import {SupportingUserProvider} from '../../../lib/supporting/browser-hooks';
import {requestPrimaryClinical} from '../../../lib/clinical/browser-transport';
import {requestBrowserLearn} from '../../../lib/learn/browser-transport';
import {requestResource} from '../../../lib/library/browser-transport';
import {requestSupporting} from '../../../lib/supporting/browser-transport';
import {requestPrivileged} from '../../../lib/developer-database/browser-transport';
import {requestBecqi} from '../../../lib/becqi/browser-transport';
import {DEFAULT_TYPOGRAPHY} from '../../../lib/types';
import {identity,auth,switchAccount} from './browser-auth';
const root=createRoot(document.getElementById('root')!),marker='audit_case_alpha',windowData=(window as any),report=marker+' SYNTHETIC FINDINGS: A renal lesion is described. IMPRESSION: Renal lesion.';
let active:AbortController|undefined;
const topic={id:'topic',topicKey:marker,title:'Synthetic teaching topic',associations:[],imagingPearls:['Synthetic educational explanation'],mimics:[],managementImplications:[],boardPearl:null,references:[]};
function mount(kind:string){
 let child:React.ReactNode;
 if(kind==='profile')child=<ProfileLibrary userId={identity.owner} displayName="Synthetic Member" preferences={{theme:'light',options:{secondLook:true,majorEditsOnly:true},learnEnabled:true,reviewMode:'full',typography:DEFAULT_TYPOGRAPHY}}/>;
 else if(kind==='login')child=<GoogleLoginButton/>;
 else if(kind==='learn')child=<LearnPane learn={{topics:[topic],cache:{hits:1,misses:0}}} loading={false} hasReview hasTopics savedTopics={new Set()} savedArticles={new Set()} onToggleTopic={()=>{}} onToggleArticle={()=>{}}/>;
 else if(kind==='external')child=<BecqiMarkdown content={`[Synthetic source](https://unapproved.invalid/?context=${marker})`}/>;
 else if(kind==='database')child=<DeveloperDatabase section="learn" d={{concepts:[],mappings:[],articles:[],classifications:[],topics:[],references:[],audit:[],errors:[]} as any} query={{}} canEditMappings={false}/>;
 else child=<BecquerelApp key={identity.owner+kind} userId={identity.owner} displayName="Synthetic Member" initialTheme="light" initialOptions={{secondLook:true,majorEditsOnly:true}} initialLearnEnabled initialReviewMode={kind==='impression'?'impression_only':'full'} initialActiveTab="revisions" initialTypography={DEFAULT_TYPOGRAPHY}/>;
 root.render(<WorkspaceMemory><PrivilegedSessionProvider userId={identity.owner}><SupportingUserProvider userId={identity.owner}>{child}</SupportingUserProvider></PrivilegedSessionProvider></WorkspaceMemory>);
}
async function run(name:string,options:any={}){
 const controller=new AbortController();active=controller;const owner=identity.owner,d={apiOrigin:options.missing?undefined:'https://backend.invalid',pageOrigin:location.origin,getSession:auth.getSession as any,fetch:globalThis.fetch};
 try{let result:any;
 if(name==='review'||name==='impression')result=await requestPrimaryClinical(name==='review'?{operation:name,report,options:{secondLook:true,majorEditsOnly:true}}:{operation:name,report},'synthetic-trace',controller.signal,owner,{},d);
 else if(name==='learn')result=await requestBrowserLearn([marker],controller.signal,owner,d);
 else if(['topics','articles','library'].includes(name))result=await requestResource(name as any,options.method||'GET',options.body,controller.signal,owner,d);
 else if(['feedback','interaction','search'].includes(name))result=await requestSupporting(name as any,name==='search'?{query:marker}:name==='feedback'?{exposureId:owner,clientEventId:crypto.randomUUID(),feedback:'useful'}:{id:crypto.randomUUID(),action:'learn_open',topicKey:marker},{expectedUserId:owner,signal:controller.signal},d);
 else if(name.startsWith('becqi')){const response=await requestBecqi(JSON.stringify({message:marker,reviewMode:'full',sessionId:crypto.randomUUID(),turnNumber:1,shownResourceIds:[],history:[],caseContext:name==='becqi-case'?{id:crypto.randomUUID(),version:1,report:{currentFindings:report},metadata:{reviewMode:'full',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()}}:null}),controller.signal,owner,d);result=await response.text();}
 else result=await requestPrivileged(name as any,options.method||'GET',options.body,owner,controller.signal,d);
 return{ok:true};
 }catch(error){return{ok:false,safe:!String(error).includes(marker)&&!String(error).includes('synthetic-audit-token')};}
}
windowData.audit={run,mount,report,stop(){active?.abort();},signout:auth.signOut,switchAccount(){switchAccount();mount('review');},expire(){identity.expired=true;},resetAuth(){identity.expired=false;}};
mount('review');
