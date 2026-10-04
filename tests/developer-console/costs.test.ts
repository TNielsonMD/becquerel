import test from 'node:test';
import assert from 'node:assert/strict';
import {observedUnitCost,scenario,filtersFrom} from '../../lib/developer-console/metrics';
test('observed monthly cost requires a complete priced thirty-day baseline and active users',()=>{
 const s={signed_up:20,active_users:10,cost30:25,unknown:0,observed_days:30};
 assert.equal(observedUnitCost(s),2.5);
 assert.equal(observedUnitCost({...s,observed_days:1}),null);
 assert.equal(observedUnitCost({...s,active_users:0}),null);
 assert.equal(observedUnitCost({...s,unknown:1}),null);
});
test('scenario revenue, contribution, fixed costs and annualization are deterministic',()=>{
 const s=scenario(100,20,2,300);
 assert.deepEqual(s,{revenue:2000,annualRevenue:24000,api:200,annualApi:2400,contribution:1800,annualContribution:21600,apiMargin:.9,operating:500,profit:1500,annualProfit:18000,margin:.75});
 assert.equal(scenario(100,15,2,300).profit,1000);
 assert.equal(scenario(250,30,2,300).profit,6700);
});
test('unknown cost remains unavailable and zero revenue never divides by zero',()=>{
 assert.equal(scenario(100,20,null,300).profit,null);
 assert.equal(scenario(100,0,2,0).apiMargin,null);
 assert.equal(filtersFrom({scope:'beta'},'costs').scope,'all');
});
