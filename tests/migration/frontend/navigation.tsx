import React, { useSyncExternalStore } from 'react';
const subscribe=(callback:()=>void)=>{window.addEventListener('popstate',callback);return()=>window.removeEventListener('popstate',callback);};
export function navigate(href:string) { history.pushState(null,'',href);window.dispatchEvent(new PopStateEvent('popstate')); }
export function useSearchParams() { const value=useSyncExternalStore(subscribe,()=>location.search,()=> '');return new URLSearchParams(value); }
export const useRouter=()=>({push:navigate,replace:navigate,refresh:()=>{}});
export default function Link({href,children,...props}:any) { const {prefetch, ...rest}=props;return <a {...rest} href={href} onClick={(e:any)=>{if(String(href).startsWith('/')&&!props.target){e.preventDefault();navigate(href);}props.onClick?.(e);}}>{children}</a>; }

export function usePathname() { return useSyncExternalStore(subscribe, () => location.pathname, () => '/revisions'); }
