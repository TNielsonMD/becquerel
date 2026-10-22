/** FUTURE RETIREMENT SIMULATION ONLY. Never imported by production code. */
export const legacyMethods = {
 '/api/review':['POST'], '/api/impression':['POST'], '/api/becqi':['POST'], '/api/learn':['POST'],
 '/api/feedback':['POST'], '/api/analytics/events':['POST'], '/api/radiographics/search':['POST'],
 '/api/saved-topics':['GET','POST','DELETE'], '/api/saved-articles':['GET','POST','DELETE'],
 '/api/developer/database':['PATCH'], '/api/developer/second-look':['GET','POST','PATCH','DELETE'],
 '/api/radiopaedia-mappings':['PATCH'], '/api/developer/model-pricing':['POST'],
} as const;
export type LegacyPath = keyof typeof legacyMethods;
export const legacyPaths = Object.keys(legacyMethods) as LegacyPath[];
// Future proxy entry guard, before updateSession. Exact paths plus framework
// trailing slash normalization only; query strings are not inspected or logged.
export const futureProxyMatcher='/((?!(?:'+legacyPaths.map(p=>p.slice(1)).join('|')+')/?$|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)';
export function bypassRetiredProxy(pathname: string) {
 return legacyPaths.includes(pathname.replace(/\/$/,'') as LegacyPath);
}
export function retirementResponse(path: LegacyPath, request: Pick<Request,'method'>) {
 const allow=[...legacyMethods[path],'HEAD','OPTIONS'].join(', ');
 const headers={'Cache-Control':'no-store, max-age=0','Content-Type':'application/json; charset=utf-8',Allow:allow};
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(request.method==='HEAD')return new Response(null,{status:410,headers});
 if(!(legacyMethods[path] as readonly string[]).includes(request.method))return Response.json({error:{code:'method_not_allowed',message:'Method unavailable.'}},{status:405,headers});
 return Response.json({error:{code:'clinical_endpoint_retired',message:'This clinical endpoint is retired. Copy unsaved work before deliberately loading the current application.'}},{status:410,headers});
}
