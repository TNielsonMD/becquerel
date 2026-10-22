// Isolated built Next runtime. No live dependency traffic is permitted.
const http=require('node:http');
const root=process.argv[2],user={id:'00000000-0000-4000-8000-000000000001',email:'synthetic@example.invalid',app_metadata:{provider:'google'},user_metadata:{}};
const tables={allowed_users:[{id:user.id,email:user.email,first_name:'Synthetic',last_name:'Member',is_active:true,can_manage_second_look_catalog:true,can_manage_radiopaedia:true,created_at:'2026-10-01'}],profiles:[],user_preferences:[]};
const effects=[];let unexpected=0;
globalThis.fetch=async(input,init)=>{
 const req=new Request(input,init),u=new URL(req.url);if(u.origin!=='https://audit.invalid'){unexpected++;throw Error('Audit dependency destination rejected');}
 if(u.pathname==='/auth/v1/user')return Response.json(user);
 if(u.pathname==='/auth/v1/.well-known/jwks.json')return Response.json({keys:[]});
 const table=u.pathname.slice('/rest/v1/'.length);if(!tables[table]){unexpected++;throw Error('Sensitive SSR table read rejected');}
 effects.push({table,method:req.method});let rows=tables[table];
 if(req.method==='POST'){const body=await req.json();let found=rows.find(r=>r.user_id===body.user_id);if(found)Object.assign(found,body);else rows.push(body);rows=[body];}
 else rows=rows.filter(r=>[...u.searchParams].every(([k,v])=>['select','order','limit','offset','on_conflict'].includes(k)||v==='is.null'&&r[k]==null||v.startsWith('eq.')&&String(r[k])===v.slice(3)));
 return req.headers.get('accept')?.includes('vnd.pgrst.object')?(rows.length?Response.json(rows[0]):Response.json({code:'PGRST116',details:'0 rows'},{status:406})):Response.json(rows);
};
(async()=>{
 const next=require(require.resolve('next',{paths:[root]}));const app=next({dev:false,dir:root,hostname:'127.0.0.1',port:0});await app.prepare();const server=http.createServer(app.getRequestHandler());
 server.listen(0,'127.0.0.1',()=>process.send({event:'ready',port:server.address().port}));
 process.on('message',async m=>{if(m.command==='state')process.send({event:'state',effects,unexpected});if(m.command==='shutdown'){server.closeAllConnections();await new Promise(r=>server.close(r));await app.close();process.send({event:'stopped'});process.exit(unexpected?1:0);}});
})().catch(()=>process.exit(1));
