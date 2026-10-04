import 'server-only';
import { notFound } from 'next/navigation';
import { requireAuthorizedUser } from '@/lib/auth/authorized-user';
import { canManageSecondLookCatalog } from '@/lib/second-look/catalog';
import { createAdminClient } from '@/lib/supabase/admin';
import { filtersFrom } from './metrics';
import type { ConsoleData } from './types';
export async function loadConsole(query:Record<string,string|string[]|undefined>,kind:'analytics'|'costs'|'system') {
 const user=await requireAuthorizedUser();
 if(!await canManageSecondLookCatalog(user.profile.email))notFound();
 const filters=filtersFrom(query,kind);
 const {data,error}=await createAdminClient().rpc('developer_console_snapshot',{p_scope:filters.scope,p_range:filters.range,p_grain:filters.grain,p_page:filters.page,p_sort:filters.sort,p_workflow:kind==='system'?filters.workflow:'all'});
 return {filters,data:error?null:data as ConsoleData|null};
}
