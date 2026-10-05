import type { BecqiStreamEvent } from './types';
export async function readBecqiStream(response: Response, onEvent: (event: BecqiStreamEvent) => void) {
  if (!response.body) throw new Error('Becqi response was interrupted. Try again.');
  const reader = response.body.getReader(); const decoder = new TextDecoder(); let buffer = '', complete = false;
  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
      const lines = buffer.split('\n'); buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (!line.trim()) continue;
        const event = JSON.parse(line) as BecqiStreamEvent;
        if (event.type === 'error') throw new Error(event.message);
        if (event.type === 'done') complete = true;
        if (['delta','resources','done'].includes(event.type)) onEvent(event);
      }
      if (buffer.length > 100_000) throw new Error('Becqi response was interrupted. Try again.');
      if (done) break;
    }
    if (!complete) throw new Error('Becqi response was interrupted. Try again.');
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
}
