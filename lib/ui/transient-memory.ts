/** Tab-local browser memory only. No serialization, browser storage, or network writes. */
export function createTransientMemory() {
  let owner: string | null = null;
  const entries = new Map<string, unknown>();
  function scope(userId: string) { if (owner !== userId) { entries.clear(); owner = userId; } }
  return {
    read<T>(userId: string, key: string): T | undefined { scope(userId); return entries.get(key) as T | undefined; },
    write<T>(userId: string, key: string, value: T) { scope(userId); entries.set(key, value); },
    clear() { entries.clear(); owner = null; },
  };
}
