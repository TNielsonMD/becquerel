let owner='00000000-0000-4000-8000-000000000001';
const listeners=new Set<(event:string,session:any)=>void>();
export const auth={getSession:async()=>({data:{session:{access_token:'synthetic-'+owner,user:{id:owner}}},error:null}),onAuthStateChange(fn:any){listeners.add(fn);return{data:{subscription:{unsubscribe(){listeners.delete(fn);}}}};}};
export const identity={get owner(){return owner;},signout(){for(const fn of listeners)fn('SIGNED_OUT',null);},switchAccount(){owner='00000000-0000-4000-8000-000000000002';for(const fn of listeners)fn('SIGNED_IN',{user:{id:owner}});}};
