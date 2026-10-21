import 'server-only';
import { createAdminClient } from '../supabase/admin';
import { filtersFrom } from './metrics';
import type { ConsoleData } from './types';
/** Caller enforces developer authorization. No Next request/session dependency. */
export async function readConsole(query: Record<string,string|string[]|undefined>, kind: 'analytics'|'costs'|'system', signal?: AbortSignal) {
 signal?.throwIfAborted();
 const filters = filtersFrom(query, kind);
 const {data,error} = await createAdminClient(signal).rpc('developer_console_snapshot', {p_scope:filters.scope,p_range:filters.range,p_grain:filters.grain,p_page:filters.page,p_sort:filters.sort,p_workflow:filters.workflow});
 signal?.throwIfAborted();
 return {filters,data:error?null:data as ConsoleData|null};
}
