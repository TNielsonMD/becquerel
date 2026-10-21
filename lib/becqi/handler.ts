import { authErrorResponse, requireAuthorizedUser } from '@/lib/auth/authorized-user';
import { executeBecqi, becqiExecutionDefaults, type BecqiExecutionDependencies } from './execution';
export { becqiError, BECQI_TIMEOUT_MS } from './execution';
type Dependencies = BecqiExecutionDependencies & { authorize: typeof requireAuthorizedUser };
const defaults: Dependencies = { ...becqiExecutionDefaults, authorize: requireAuthorizedUser };
/** Existing cookie entrypoint; clinical execution is shared with Node. */
export async function handleBecqi(request: Request, schedule: (work: () => Promise<void>) => void, dependencies: Dependencies = defaults) {
 let user;
 try { user = await dependencies.authorize(); } catch (error) { return authErrorResponse(error); }
 const {authorize: _, ...execution} = dependencies;
 return executeBecqi(request, user.authUser.id, schedule, execution);
}
