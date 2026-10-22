// Load only copied production CJS plus test-owned SQL engine and synthetic wire I/O.
const {createBackend}=require(process.argv[2]);
const {PGlite}=require(process.argv[3]);
const {readFileSync}=require('node:fs');
const mode=process.argv[5];
Object.assign(process.env,{SUPABASE_URL:'https://compiled-pricing.invalid',NEXT_PUBLIC_SUPABASE_URL:'https://compiled-pricing.invalid',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'synthetic-public',SUPABASE_SERVICE_ROLE_KEY:'synthetic-private'});
const users=['a','b'].map((_,i)=>({id:`00000000-0000-4000-8000-00000000000${i+1}`,email:`compiled${i}@example.invalid`}));
const tables={allowed_users:users.map(u=>({email:u.email,first_name:'Synthetic',last_name:'Developer',is_active:true,can_manage_second_look_catalog:true,can_manage_radiopaedia:false})),profiles:[],user_preferences:[]};
const send=x=>{if(process.connected)process.send(x);};
let release,unexpected=0,inserts=0,authCalls=0;
(async()=>{
 const db=new PGlite();await db.exec('create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create table public.profiles(id uuid primary key);create table public.second_look_exposures(id uuid primary key);');await db.exec(readFileSync(process.argv[4],'utf8'));
 await db.query('insert into auth.users values($1),($2)',users.map(u=>u.id));
 await db.query("insert into member_api_requests(id,user_id,feature,started_at,outcome,duration_ms) values('10000000-0000-4000-8000-000000000001',$1,'review','2026-10-01','success',0)",[users[0].id]);
 await db.exec("insert into member_model_usage(id,request_id,model,input_tokens,cached_input_tokens,output_tokens) values(gen_random_uuid(),'10000000-0000-4000-8000-000000000001','synthetic-model',100,20,10)");
 globalThis.fetch=async(input,init)=>{
  const req=new Request(input,init),url=new URL(req.url),table=url.pathname.slice('/rest/v1/'.length);
  if(url.origin!=='https://compiled-pricing.invalid'){unexpected++;throw Error('Unexpected destination');}
  if(url.pathname==='/auth/v1/user'){authCalls++;const i=['Bearer a','Bearer b'].indexOf(req.headers.get('authorization'));return i<0?Response.json({msg:'Rejected',code:'bad_jwt'},{status:401}):Response.json(users[i]);}
  if(!url.pathname.startsWith('/rest/v1/')){unexpected++;throw Error('Unexpected path');}
  const body=['POST','PATCH'].includes(req.method)?await req.json():null;
  let rows;
  try{
   if(table==='model_pricing'&&req.method==='POST'){
    inserts++;rows=(await db.query('insert into model_pricing(model,effective_from,input_usd_per_million,cached_input_usd_per_million,output_usd_per_million) values($1,$2,$3,$4,$5) returning *',[body.model,body.effective_from,body.input_usd_per_million,body.cached_input_usd_per_million,body.output_usd_per_million])).rows;
    if(mode==='pending')await new Promise(r=>{release=r;send({event:'mutation_pending'});});
    if(mode==='lost')return Response.json({code:'lost_ack',message:'SECRET_SQL'},{status:400});
   }else if(table==='model_pricing'&&req.method==='GET')rows=(await db.query('select effective_from from model_pricing where model=$1 and effective_from>$2 order by effective_from limit 1',[url.searchParams.get('model').slice(3),url.searchParams.get('effective_from').slice(3)])).rows;
   else if(table==='member_model_usage'&&req.method==='GET'){
    if(url.searchParams.get('estimated_cost_usd')!=='is.null')throw Error('Missing guard');
    rows=(await db.query("select u.id,u.input_tokens::float8,u.cached_input_tokens::float8,u.output_tokens::float8,json_build_object('started_at',r.started_at) member_api_requests from member_model_usage u join member_api_requests r on r.id=u.request_id where u.model=$1 and u.estimated_cost_usd is null order by u.id limit $2 offset $3",[url.searchParams.get('model').slice(3),Number(url.searchParams.get('limit')),Number(url.searchParams.get('offset'))])).rows;
   }else if(table==='member_model_usage'&&req.method==='PATCH'){
    if(url.searchParams.get('estimated_cost_usd')!=='is.null')throw Error('Missing guard');
    rows=(await db.query('update member_model_usage set pricing_id=$1,estimated_cost_usd=$2 where id=$3 and estimated_cost_usd is null returning *',[body.pricing_id,body.estimated_cost_usd,url.searchParams.get('id').slice(3)])).rows;
   }else if(tables[table]){
    rows=tables[table];const match=r=>[...url.searchParams].every(([k,v])=>['select','on_conflict','limit'].includes(k)||v.startsWith('eq.')&&String(r[k])===v.slice(3));
    if(req.method==='GET')rows=rows.filter(match);
    else if(req.method==='POST'){const found=rows.find(r=>r.user_id===body.user_id);if(found)Object.assign(found,body);else rows.push(body);rows=[body];}
    else{unexpected++;throw Error('Unexpected method');}
   }else{unexpected++;throw Error('Unexpected table');}
  }catch(e){return Response.json({code:e.code||'synthetic',message:'SECRET_SQL'},{status:400});}
  return req.headers.get('accept')?.includes('vnd.pgrst.object')?(rows.length?Response.json(rows[0]):Response.json({code:'PGRST116',details:'0 rows'},{status:406})):Response.json(rows);
 };
 const backend=createBackend({developerAllowedOrigins:['http://localhost:39500'],modelPricingDeadlineMs:mode==='pending'?100:180000,shutdownGraceMs:1000});
 process.on('message',async msg=>{try{
  if(msg.command==='release')release?.();
  if(msg.command==='revoke')tables.allowed_users[0].can_manage_second_look_catalog=false;
  if(msg.command==='drain')await backend.application.drain();
  if(msg.command==='stop')backend.application.stopAcceptingRequests();
  if(msg.command==='shutdown'){const result=await backend.shutdown();await db.close();send({event:'stopped',...result});process.exit(result.forced?1:0);return;}
  send({event:'reply',id:msg.id,authCalls,unexpected,inserts,pending:backend.application.pendingWork(),prices:(await db.query('select * from model_pricing')).rows,usage:(await db.query('select * from member_model_usage')).rows});
 }catch{send({event:'fixture_failed'});process.exit(1);}});
 const {port}=await backend.listen();send({event:'ready',port});
})().catch(error=>{console.error(error);process.exit(1);});
