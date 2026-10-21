// Synthetic external transports only. Runs the copied production distribution.
const { createBackend } = require(process.argv[2]);
const mode=process.argv[3]||'normal';
const snapshot=JSON.parse(process.env.SYNTHETIC_CONSOLE_DATA||'null');
Object.assign(process.env,{SUPABASE_URL:'https://privileged-compiled.invalid',NEXT_PUBLIC_SUPABASE_URL:'https://privileged-compiled.invalid',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'synthetic-public',SUPABASE_SERVICE_ROLE_KEY:'synthetic-private'});
const users=['a','b'].map((_,i)=>({id:`00000000-0000-4000-8000-00000000000${i+1}`,email:`compiled${i}@example.invalid`}));
const id='10000000-0000-4000-8000-000000000001',mapping='10000000-0000-4000-8000-000000000003',version='2026-10-04T00:00:00.000Z';
const tables={allowed_users:users.map(user=>({email:user.email,first_name:'Synthetic',last_name:'Developer',is_active:true,can_manage_second_look_catalog:true,can_manage_radiopaedia:true})),profiles:[],user_preferences:[],second_look_concepts:[{id,concept_key:'synthetic_compiled',display_name:'Synthetic compiled',lifecycle_status:'candidate',default_severity:'medium',canonical_prompt_text:null,merged_into_id:null,created_at:version,updated_at:version}],radiopaedia_topic_mappings:[{id:mapping,status:'candidate',radiopaedia_url:'https://radiopaedia.org/articles/synthetic',updated_at:version}],radiographics_articles:[],knowledge_topics:[],second_look_global_utility:[],second_look_concept_aliases:[],second_look_taxonomy_values:[],second_look_taxonomy_aliases:[],second_look_concept_applicability:[],second_look_catalog_audit:[],second_look_taxonomy_audit:[],radiographics_concepts:[],radiographics_concept_synonyms:[],radiographics_article_concepts:[]};
for(const table of ['member_api_requests','member_model_usage','member_interactions','second_look_exposures','second_look_feedback_events','saved_topics','saved_articles','member_analytics_config'])tables[table]=[];
tables.allowed_users.forEach((row,i)=>Object.assign(row,{id:users[i].id,created_at:version}));
let authCalls=0,unexpectedRequests=0,purges=0,release;
const send=value=>{if(process.connected)process.send(value);};
globalThis.fetch=async(input,init)=>{
 const req=new Request(input,init),url=new URL(req.url);
 if(url.origin!=='https://privileged-compiled.invalid'){unexpectedRequests++;throw new Error('Unexpected compiled destination');}
 if(url.pathname==='/auth/v1/admin/users')return Response.json({users:users.map(user=>({...user,created_at:version})),aud:'authenticated'});
 if(url.pathname==='/auth/v1/user'){authCalls++;const index=['Bearer a','Bearer b'].indexOf(req.headers.get('authorization'));return index<0?Response.json({msg:'Invalid token',code:'bad_jwt'},{status:401}):Response.json(users[index]);}
 if(!url.pathname.startsWith('/rest/v1/')){unexpectedRequests++;throw new Error('Unexpected compiled path');}
 const table=url.pathname.slice('/rest/v1/'.length);
 if(table==='rpc/developer_console_snapshot'){if(mode==='pending')await new Promise(resolve=>{release=resolve;send({event:'query_pending'});});return Response.json(snapshot);}
 if(table==='rpc/purge_second_look_review'){purges++;if(mode==='pending')await new Promise(resolve=>{release=resolve;send({event:'mutation_pending'});});return Response.json({purged:true});}
 if(!tables[table]){unexpectedRequests++;throw new Error('Unexpected compiled table');}
 const rows=tables[table],match=row=>[...url.searchParams].every(([key,value])=>{if(['select','order','offset','limit','columns','on_conflict'].includes(key))return true;if(value==='not.is.null')return row[key]!=null;if(value.startsWith('eq.'))return String(row[key])===value.slice(3);if(value.startsWith('neq.'))return String(row[key])!==value.slice(4);if(value.startsWith('in.'))return value.slice(4,-1).split(',').includes(String(row[key]));unexpectedRequests++;throw new Error('Unexpected compiled filter');});
 let selected=rows.filter(match);
 if(req.method==='POST'){const body=await req.json();selected=[];for(const value of Array.isArray(body)?body:[body]){const keys=(url.searchParams.get('on_conflict')||'id').split(','),existing=rows.find(row=>keys.every(key=>value[key]!=null&&row[key]===value[key]));if(existing){Object.assign(existing,value);selected.push(existing);}else{const row={id:crypto.randomUUID(),...value};rows.push(row);selected.push(row);}}}
 if(req.method==='PATCH'){const body=await req.json();selected.forEach(row=>Object.assign(row,body));}
 if(req.method==='HEAD')return new Response(null,{headers:{'Content-Range':'0-0/'+selected.length}});
 const fields=url.searchParams.get('select');if(fields&&fields!=='*')selected=selected.map(row=>Object.fromEntries(fields.split(',').filter(key=>key in row).map(key=>[key,row[key]])));
 if(req.headers.get('accept')?.includes('vnd.pgrst.object'))return selected.length===1?Response.json(selected[0]):Response.json({code:'PGRST116',details:'0 rows'},{status:406});
 return Response.json(selected);
};
const backend=createBackend({developerAllowedOrigins:['http://localhost:39500'],developerDeadlineMs:mode==='pending'?100:30000,shutdownGraceMs:1000});
process.on('message',async msg=>{try{if(msg.command==='release')release?.();if(msg.command==='revokeDeveloper')tables.allowed_users[0].can_manage_second_look_catalog=false;if(msg.command==='revokeMapping')tables.allowed_users[0].can_manage_radiopaedia=false;if(msg.command==='deactivate')tables.allowed_users[0].is_active=false;if(msg.command==='drain')await backend.application.drain();if(msg.command==='shutdown'){const result=await backend.shutdown();send({event:'stopped',...result});process.exit(result.forced?1:0);return;}send({event:'reply',id:msg.id,authCalls,unexpectedRequests,purges,audits:tables.second_look_catalog_audit,concepts:tables.second_look_concepts,pending:backend.application.pendingWork()});}catch{send({event:'fixture_failed'});process.exit(1);}});
backend.listen().then(({port})=>send({event:'ready',port}),()=>process.exit(1));
