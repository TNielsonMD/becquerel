import type { ConsoleFilters, Snapshot } from './types';
export const safeRatio=(n:number,d:number)=>d>0?n/d:null;
export const dollars=(n:number|null)=>n==null?'Not available':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:4}).format(n);
export const percentage=(n:number|null)=>n==null?'Not available':`${(n*100).toFixed(1)}%`;
export const duration=(n:number|null)=>n==null?'Not available':`${(n/1000).toFixed(2)} s`;
export const workflowName=(f:string)=>f==='review'?'Full Review':f==='impression'?'Impression Only':f==='learn'?'Learn':f==='becqi'?'Becqi':f;
export function filtersFrom(query:Record<string,string|string[]|undefined>,kind:'analytics'|'costs'|'system'):ConsoleFilters {
 const value=(key:string)=>typeof query[key]==='string'?query[key] as string:'';
 const allowed=(key:string,values:string[],fallback:string)=>values.includes(value(key))?value(key):fallback;
 const range=allowed('range',kind==='system'?['24h','7','30']:['7','30','90','183','365','all'],kind==='system'?'7':'30');
 return {scope:kind==='analytics'?allowed('scope',['beta','all'],'beta') as 'beta'|'all':'all',range,grain:range==='all'?'monthly':allowed('grain',['daily','weekly','monthly'],'daily') as ConsoleFilters['grain'],page:Math.max(1,Math.min(100000,Math.floor(Number(value('page'))||1))),sort:allowed('sort',['month','lifetime','unit','reviews'],'month'),workflow:allowed('workflow',['all','review','impression','learn','becqi'],'all')};
}
export function observedUnitCost(snapshot:Snapshot):number|null {
 // A partial launch window is not a full month. Require 30 observed days.
 return snapshot.active_users>0&&snapshot.unknown===0&&snapshot.observed_days>=30?snapshot.cost30/snapshot.active_users:null;
}
export function scenario(users:number,price:number,unitCost:number|null,fixed:number) {
 const revenue=users*price,api=unitCost==null?null:users*unitCost,contribution=api==null?null:revenue-api,profit=contribution==null?null:contribution-fixed;
 return {revenue,annualRevenue:revenue*12,api,annualApi:api==null?null:api*12,contribution,annualContribution:contribution==null?null:contribution*12,apiMargin:contribution==null?null:safeRatio(contribution,revenue),operating:api==null?null:api+fixed,profit,annualProfit:profit==null?null:profit*12,margin:profit==null?null:safeRatio(profit,revenue)};
}
