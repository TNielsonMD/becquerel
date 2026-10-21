import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {filtersFrom,duration} from '../../lib/developer-console/metrics';
test('System restricts periods and workflow filters, and exposes missing latency honestly',()=>{
 assert.equal(filtersFrom({range:'all',workflow:'secret'},'system').range,'7');
 assert.equal(filtersFrom({range:'24h',workflow:'learn'},'system').workflow,'learn');
 assert.equal(duration(null),'Not available');assert.equal(duration(1250),'1.25 s');
});
test('System metadata additions are narrow and privileged RPC cannot be called by browsers',()=>{
 const sql=readFileSync('supabase/migrations/20261004140000_developer_console.sql','utf8');
 assert.match(sql,/http_status integer check/);
 assert.match(sql,/failure_category text check/);
 assert.match(sql,/from public,anon,authenticated/);
 assert.match(sql,/to service_role/);
 const loader=readFileSync('lib/developer-console/data.ts','utf8');
 assert.ok(loader.indexOf('canManageSecondLookCatalog(user.profile.email)')<loader.indexOf('return readConsole('));
 assert.match(loader,/import 'server-only'/);
 const service=readFileSync('lib/developer-console/service.ts','utf8');
 assert.match(service,/import 'server-only'/);assert.match(service,/rpc\('developer_console_snapshot'/);
 const backend=readFileSync('backend/src/routes/privileged.ts','utf8');assert.ok(backend.indexOf('requireBearerPermission(user,')<backend.indexOf('await readConsole('));
 const tracker=readFileSync('lib/member-analytics/tracking.ts','utf8');
 assert.match(tracker,/httpStatus = result.status/);
 assert.doesNotMatch(tracker,/result\.(text|json)\(/);
});
