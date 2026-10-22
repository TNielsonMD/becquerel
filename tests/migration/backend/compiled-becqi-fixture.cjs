// Synthetic external transports only. Runs the copied production distribution.
const { createBackend } = require(process.argv[2]);
const mode=process.argv[3]||'normal';
Object.assign(process.env,{SUPABASE_URL:'https://privileged-compiled.invalid',NEXT_PUBLIC_SUPABASE_URL:'https://privileged-compiled.invalid',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'synthetic-public',SUPABASE_SERVICE_ROLE_KEY:'synthetic-private',OPENAI_API_KEY:'synthetic-openai',MOCK_AI:'false'});
const users=['a','b'].map((_,i)=>({id:`00000000-0000-4000-8000-00000000000${i+1}`,email:`compiled${i}@example.invalid`}));
const id='10000000-0000-4000-8000-000000000001',mapping='10000000-0000-4000-8000-000000000003',version='2026-10-04T00:00:00.000Z';
const tables={allowed_users:users.map(user=>({email:user.email,first_name:'Synthetic',last_name:'Developer',is_active:true,can_manage_second_look_catalog:true,can_manage_radiopaedia:true})),profiles:[],user_preferences:[],second_look_concepts:[{id,concept_key:'synthetic_compiled',display_name:'Synthetic compiled',lifecycle_status:'candidate',default_severity:'medium',canonical_prompt_text:null,merged_into_id:null,created_at:version,updated_at:version}],radiopaedia_topic_mappings:[{id:mapping,status:'candidate',radiopaedia_url:'https://radiopaedia.org/articles/synthetic',updated_at:version}],radiographics_articles:[],knowledge_topics:[],second_look_global_utility:[],second_look_concept_aliases:[],second_look_taxonomy_values:[],second_look_taxonomy_aliases:[],second_look_concept_applicability:[],second_look_catalog_audit:[],second_look_taxonomy_audit:[],radiographics_concepts:[],radiographics_concept_synonyms:[],radiographics_article_concepts:[]};
for(const table of ['member_api_requests','member_model_usage','member_interactions','saved_topics','saved_articles','second_look_exposures'])tables[table]=[];tables.model_pricing=[{id:'synthetic-price',model:'gpt-6.1-sol',effective_from:'2020-01-01T00:00:00Z',input_usd_per_million:2,cached_input_usd_per_million:1,output_usd_per_million:10}];const leases=new Map();let providerCalls=0;let lastParams;
let authCalls=0,unexpectedRequests=0,purges=0,release;
const send=value=>{if(process.connected)process.send(value);};
globalThis.fetch=async(input,init)=>{
 const req=new Request(input,init),url=new URL(req.url);
 if(url.origin==='https://api.openai.com'&&url.pathname==='/v1/responses'){
  providerCalls++;const params=await req.json();lastParams={model:params.model,reasoning:params.reasoning,store:params.store,max_output_tokens:params.max_output_tokens};
  const encoder=new TextEncoder();let ended=false;
  return new Response(new ReadableStream({start(controller){const emit=e=>{if(!ended)controller.enqueue(encoder.encode('data: '+JSON.stringify(e)+'\n\n'));};const done=()=>{if(ended)return;emit({type:'response.output_text.delta',delta:'compiled final'});emit({type:'response.completed',response:{id:'synthetic-compiled-response',model:params.model,usage:{input_tokens:100,output_tokens:20}}});ended=true;controller.close();};const abort=()=>{if(!ended){ended=true;controller.close();}};req.signal.addEventListener('abort',abort,{once:true});emit({type:'response.output_text.delta',delta:'compiled first '});if(mode==='pending'||mode==='timeout'){release=done;send({event:'provider_pending'});}else done();},cancel(){ended=true;}}),{headers:{'Content-Type':'text/event-stream'}});
 }
 if(url.origin!=='https://privileged-compiled.invalid'){unexpectedRequests++;throw new Error('Unexpected compiled destination');}
 if(url.pathname==='/auth/v1/user'){authCalls++;const index=['Bearer a','Bearer b'].indexOf(req.headers.get('authorization'));return index<0?Response.json({msg:'Invalid token',code:'bad_jwt'},{status:401}):Response.json(users[index]);}
 if(!url.pathname.startsWith('/rest/v1/')){unexpectedRequests++;throw new Error('Unexpected compiled path');}
 const table=url.pathname.slice('/rest/v1/'.length);
 if(table==='rpc/acquire_becqi_generation'){const body=await req.json();if(leases.has(body.p_user_id))return Response.json({allowed:false,concurrent:true,retry_after:2});leases.set(body.p_user_id,body.p_request_id);return Response.json({allowed:true});}
 if(table==='rpc/release_becqi_generation'){const body=await req.json();if(leases.get(body.p_user_id)===body.p_request_id)leases.delete(body.p_user_id);return Response.json(null);}
 if(table==='rpc/purge_second_look_review'){purges++;if(mode==='pending')await new Promise(resolve=>{release=resolve;send({event:'mutation_pending'});});return Response.json({purged:true});}
 if(!tables[table]){unexpectedRequests++;throw new Error('Unexpected compiled table');}
 const rows=tables[table],match=row=>[...url.searchParams].every(([key,value])=>{if(['select','order','offset','limit','columns','on_conflict'].includes(key))return true;if(value==='not.is.null')return row[key]!=null;if(value.startsWith('lte.'))return row[key]==null||String(row[key])<=value.slice(4);if(value.startsWith('eq.'))return String(row[key])===value.slice(3);if(value.startsWith('neq.'))return String(row[key])!==value.slice(4);if(value.startsWith('in.'))return value.slice(4,-1).split(',').includes(String(row[key]));unexpectedRequests++;throw new Error('Unexpected compiled filter');});
 let selected=rows.filter(match);
 if(req.method==='POST'){const body=await req.json();selected=[];for(const value of Array.isArray(body)?body:[body]){const keys=(url.searchParams.get('on_conflict')||'id').split(','),existing=rows.find(row=>keys.every(key=>value[key]!=null&&row[key]===value[key]));if(existing){Object.assign(existing,value);selected.push(existing);}else{const row={id:crypto.randomUUID(),...value};rows.push(row);selected.push(row);}}}
 if(req.method==='PATCH'){const body=await req.json();selected.forEach(row=>Object.assign(row,body));}
 if(req.method==='HEAD')return new Response(null,{headers:{'Content-Range':'0-0/'+selected.length}});
 const fields=url.searchParams.get('select');if(fields&&fields!=='*')selected=selected.map(row=>Object.fromEntries(fields.split(',').filter(key=>key in row).map(key=>[key,row[key]])));
 if(req.headers.get('accept')?.includes('vnd.pgrst.object'))return selected.length===1?Response.json(selected[0]):Response.json({code:'PGRST116',details:'0 rows'},{status:406});
 return Response.json(selected);
};
const backend=createBackend({becqiAllowedOrigins:['http://localhost:39500'],becqiDeadlineMs:mode==='timeout'?100:240000,shutdownGraceMs:1000});
process.on('message',async msg=>{try{if(msg.command==='release')release?.();if(msg.command==='revokeDeveloper')tables.allowed_users[0].can_manage_second_look_catalog=false;if(msg.command==='revokeMapping')tables.allowed_users[0].can_manage_radiopaedia=false;if(msg.command==='deactivate')tables.allowed_users[0].is_active=false;if(msg.command==='drain')await backend.application.drain();if(msg.command==='shutdown'){const result=await backend.shutdown();send({event:'stopped',...result});process.exit(result.forced?1:0);return;}send({event:'reply',id:msg.id,authCalls,unexpectedRequests,purges,providerCalls,lastParams,leases:leases.size,requests:tables.member_api_requests,usage:tables.member_model_usage,audits:tables.second_look_catalog_audit,concepts:tables.second_look_concepts,pending:backend.application.pendingWork()});}catch{send({event:'fixture_failed'});process.exit(1);}});
backend.listen().then(({port})=>send({event:'ready',port}),()=>process.exit(1));
