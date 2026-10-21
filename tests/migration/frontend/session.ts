// Synthetic browser-only session double; never selected by production imports.
export let userId = '00000000-0000-4000-8000-000000000001';
const listeners = new Set<(event: string, session: any) => void>();
export const currentSession = () => userId ? { access_token: userId.endsWith('2') ? 'b' : 'a', user: { id: userId } } : null;
export function setIdentity(next: string) { userId = next; for (const listener of listeners) listener(next ? 'SIGNED_IN' : 'SIGNED_OUT', currentSession()); }
export function createClient() { return { auth: { getSession: async () => ({ data: { session: currentSession() }, error: null }), onAuthStateChange(callback: (event: string, session: any) => void) { listeners.add(callback); return { data: { subscription: { unsubscribe: () => listeners.delete(callback) } } }; }, signOut: async () => setIdentity('') } }; }
