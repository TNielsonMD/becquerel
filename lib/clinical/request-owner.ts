/** Request-local owner for one mounted workspace. Contains no cross-request/global state. */
export function createClinicalRequestOwner(){
 let current:AbortController|null=null;
 return {
  begin(){if(current)return null;return current=new AbortController();},
  owns(controller:AbortController){return current===controller&&!controller.signal.aborted;},
  active(){return current!==null;},
  finish(controller:AbortController){if(current!==controller)return false;current=null;return true;},
  cancel(){const previous=current;current=null;previous?.abort();},
 };
}
