import { privilegedHarness } from './privileged-harness';
import { USER_A, USER_B } from './route-harness';
export function analyticsHarness() {
 const h=privilegedHarness(), original=h.fetch;
 for(const table of ['member_analytics_config','second_look_feedback_events','saved_topics','saved_articles'])h.tables[table]??=[];
 h.tables.member_analytics_config=[{id:'config',tracking_started_at:'2026-10-01T00:00:00Z'}];
 h.fetch=async(input,init)=>{const req=new Request(input,init),url=new URL(req.url);if(url.pathname==='/auth/v1/admin/users'){h.calls.push({table:'auth_admin_users',method:req.method,query:url.search});return Response.json({users:[USER_A,USER_B].map((id,i)=>({id,email:`member${i}@example.invalid`,created_at:'2026-10-01T00:00:00Z',last_sign_in_at:'2026-10-04T00:00:00Z'})),aud:'authenticated'});}return original(input,init);};
 h.rpc=async(name,body)=>{if(name!=='developer_console_snapshot')throw new Error('Unexpected analytics RPC');return consoleFixture(body);};
 return h;
}
export function consoleFixture(filters:any={}) {
 return {meta:{now:'2026-10-04T12:00:00Z',tracking:'2026-10-01T00:00:00Z',since:'2026-10-01T00:00:00Z',grain:filters.p_grain??'daily',scope:filters.p_scope??'beta',members:2,signed_up:1,member_pages:1,highest_cost_member:{id:USER_A,name:'Synthetic member',cost:.03,unknown:1}},kpis:{dau:1,wau:2,mau:2,reviews:3,reviews7:3,reviews30:3,full_count:2,impression_count:1,review_users:2},series:[],costs:['Today','This week','Last 7 days','Last 30 days','Last 90 days','This month','Last month','Recorded lifetime'].map(label=>({label,requests:4,reviews:3,active_users:2,cost:.03,unknown:1})),workflows:[{feature:'review',requests:4,cost:.03,unknown:1,success:2,failed:1,pending:1,average_latency:100,p50_latency:100,p90_latency:200,p95_latency:300,max_latency:400}],models:[],members:[],leaders:{total:[],recent:[],days:[],engagement:[],cost:[]},distribution:{users:2,reviews:3,mean:1.5,quantiles:null,top10:null,top25:null},study:{reviews:3,mix:[]},second_look:{exposures:2,interactions:1,useful:1,negative:0,concepts:[]},adoption:[],growth:{series:[],confirmed_logins:1,observed_first_logins:1,average_hours:1},snapshot:{signed_up:1,active_users:2,cost30:.03,unknown:1,observed_days:3},health:{requests:4,success:2,failed:1,pending:1,average_latency:100,p50_latency:100,p90_latency:200,p95_latency:300},failures:[],unattributed_cost:0};
}
