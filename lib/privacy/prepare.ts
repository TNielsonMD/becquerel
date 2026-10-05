/** Shared validation boundary for future PHI processing. No logging or persistence here. */
export class RequestPreparationError extends Error {
  constructor(public code: "malformed_request" | "oversized_context", public status = 400) { super(code === "oversized_context" ? "This case is too large for Becqi. Shorten the report and try again." : "Check your message and try again."); }
}
export async function readClinicalRequest(request: Request, maxBytes = 600_000): Promise<unknown> {
  if (Number(request.headers.get("content-length")) > maxBytes) throw new RequestPreparationError("oversized_context", 413);
  const reader = request.body?.getReader();
  if (!reader) throw new RequestPreparationError("malformed_request");
  const decoder = new TextDecoder(); let text = "", size = 0;
  try {
    while (true) { const { done, value } = await reader.read(); if (done) break; size += value.byteLength; if (size > maxBytes) { await reader.cancel(); throw new RequestPreparationError("oversized_context", 413); } text += decoder.decode(value, { stream: true }); }
    text += decoder.decode();
    return JSON.parse(text);
  } catch (error) { if (error instanceof RequestPreparationError) throw error; throw new RequestPreparationError("malformed_request"); }
  finally { reader.releaseLock(); }
}
