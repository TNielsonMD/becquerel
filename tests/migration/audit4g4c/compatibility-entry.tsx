/** TEST-ONLY proposed upgrade UX. Current application does not import this. */
import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {compatibility,operation,type Operation} from './compatibility';
const report='synthetic_unsaved_report',chat='synthetic_becqi_conversation';
function UpgradeSimulation(){
 const [armed,setArmed]=useState(false),[minimum,setMinimum]=useState(1),[available,setAvailable]=useState(true),[text,setText]=useState(report),[impression,setImpression]=useState('synthetic_completed_impression'),[chatText]=useState(chat),[op,setOp]=useState<Operation>({pending:false,submissions:0,outcome:'idle'}),[reloadRequested,setReload]=useState(false);
 const policy={schema:1,epoch:1,minimumCapability:minimum,mode:'enforce',expiresAt:61000};
 const decision=compatibility(armed,1,available?policy:null,1000);
 (window as any).cutoverFixture={arm:()=>{setArmed(true);setMinimum(2);},unavailable:()=>{setArmed(true);setAvailable(false);},complete:()=>{setOp(s=>operation(s,'complete',decision));setImpression('synthetic_late_completed_impression');},state:()=>({submissions:op.submissions,outcome:op.outcome,reloadRequested})};
 return <main><h1>Future compatibility simulation</h1>{decision.message&&<p role="alert">{decision.message}</p>}<label>Report<textarea value={text} onChange={e=>setText(e.target.value)}/></label><label>Impression<textarea readOnly value={impression}/></label><label>Becqi conversation<textarea readOnly value={chatText}/></label><button disabled={!decision.allowNew||op.pending} onClick={()=>setOp(s=>operation(s,'submit',decision))}>Start clinical request</button><button disabled={!op.pending} onClick={()=>setOp(s=>operation(s,'disconnect',decision))}>Stop request</button><p role="status">{op.outcome==='uncertain'?'The interrupted request may have completed. No automatic retry.':op.outcome}</p><button onClick={()=>void navigator.clipboard.writeText(text)}>Copy report</button><button onClick={()=>void navigator.clipboard.writeText(impression)}>Copy impression</button><button onClick={()=>void navigator.clipboard.writeText(chatText)}>Copy conversation</button><button onClick={()=>{if(window.confirm('Reload clears transient report and chat. Copy your work first.'))setReload(true);}}>Reload deliberately</button></main>;
}
createRoot(document.getElementById('root')!).render(<UpgradeSimulation/>);
