import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {filtersFrom,safeRatio} from '../../lib/developer-console/metrics';
import {qualifyingActivity} from '../../lib/member-analytics/metrics';
import type {AnalyticsData,ApiRequest} from '../../lib/member-analytics/types';
test('analytics filters allow only supported ranges, cohorts, grains and bounded pages',()=>{
 assert.deepEqual(filtersFrom({scope:'all',range:'all',grain:'daily',page:'-3'},'analytics'),{scope:'all',range:'all',grain:'monthly',page:1,sort:'month',workflow:'all'});
 assert.equal(filtersFrom({scope:'anything',range:'unlimited',page:'Infinity'},'analytics').scope,'beta');
 assert.equal(filtersFrom({page:'10000000'},'analytics').page,100000);
 assert.equal(safeRatio(0,0),null);
});
test('qualifying activity includes Learn and explicit actions but excludes passive views, demos, failures and exposures',()=>{
 const request=(feature:ApiRequest['feature'],extra:Partial<ApiRequest>={})=>({user_id:'u',feature,outcome:'success',is_mock:false,started_at:'2026-10-04T12:00Z',...extra} as ApiRequest);
 const d={requests:[request('review'),request('impression'),request('learn'),request('learn',{outcome:'failed'}),request('review',{is_mock:true}),request('learn',{user_id:'other'})],interactions:[{user_id:'u',action:'edits_view',created_at:'passive'},{user_id:'u',action:'mode_full',created_at:'mode'},{user_id:'u',action:'learn_open',created_at:'open'},{user_id:'u',action:'second_look_rating_edit',created_at:'click'}],feedback:[{user_id:'u',created_at:'feedback'}]} as AnalyticsData;
 assert.deepEqual(qualifyingActivity(d,'u'),['2026-10-04T12:00Z','2026-10-04T12:00Z','2026-10-04T12:00Z','open','click','feedback']);
 assert.deepEqual(qualifyingActivity(d,null),[]);
});
test('database aggregates protect tiny cohorts, de-duplicate study reviews, latest ratings, and overlap-aware active users',()=>{
 const sql=readFileSync('supabase/migrations/20261004140000_developer_console.sql','utf8');
 assert.match(sql,/users>=10 and reviews>0/);
 assert.match(sql,/distinct on\(user_id,review_event_id\)/);
 assert.match(sql,/distinct on\(exposure_id\)/);
 assert.match(sql,/count\(distinct user_id\) as active_users/);
 assert.match(sql,/limit 25 offset/);
 assert.match(sql,/limit 30/);
 assert.doesNotMatch(sql,/(create|alter|drop) policy/i);
});
