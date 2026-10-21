import 'server-only';
import { notFound } from 'next/navigation';
import { requireAuthorizedUser } from '@/lib/auth/authorized-user';
import { canManageSecondLookCatalog } from '@/lib/second-look/catalog';
import { readConsole } from './service';
export async function loadConsole(query:Record<string,string|string[]|undefined>,kind:'analytics'|'costs'|'system') {
 const user=await requireAuthorizedUser();
 if(!await canManageSecondLookCatalog(user.profile.email))notFound();
 return readConsole(query,kind);
}
