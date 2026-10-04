export async function fetchWithRetry(url: string, init: RequestInit = {}, attempts = 3) {
  let last: unknown;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const response = await fetch(url, { ...init, headers: { "User-Agent": "Becquerel-RadioGraphics-Metadata-Ingest/1.0 (respectful public metadata fetch)", Accept: "text/html,application/json", ...init.headers }, signal: AbortSignal.timeout(30_000) });
      if (response.ok) return response;
      if (response.status === 401 || response.status === 403 || response.status === 404) throw Object.assign(new Error(`HTTP ${response.status}`), { permanent: true });
      if (response.status === 429) last = new Error("HTTP 429 rate limited"); else if (response.status >= 500) last = new Error(`HTTP ${response.status}`); else throw Object.assign(new Error(`HTTP ${response.status}`), { permanent: true });
    } catch (error) {
      last = error;
      if ((error as { permanent?: boolean }).permanent) throw error;
    }
    if (attempt < attempts - 1) await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt));
  }
  throw last instanceof Error ? last : new Error("Request failed");
}
