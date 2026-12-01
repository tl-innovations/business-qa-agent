/**
 * Server-sent events over fetch. EventSource can't POST or send an Authorization header, so the
 * UI reads /ask/stream as a plain response body and parses it here. Comment lines (the server's
 * `: keep-alive` heartbeat) are skipped; each event's `data:` lines are joined and parsed as JSON.
 */

export async function* readSse(body: ReadableStream<Uint8Array>): AsyncGenerator {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    while (true) {
      // Chunks must be read in order.
      // oxlint-disable-next-line no-await-in-loop
      const { value, done } = await reader.read();
      if (value) buffer += decoder.decode(value, { stream: true });
      if (done) buffer += decoder.decode();
      buffer = buffer.replace(/\r\n?/g, '\n');
      let boundary = buffer.indexOf('\n\n');
      while (boundary !== -1) {
        const parsed = parseBlock(buffer.slice(0, boundary));
        buffer = buffer.slice(boundary + 2);
        if (parsed !== undefined) yield parsed;
        boundary = buffer.indexOf('\n\n');
      }
      if (done) {
        const parsed = parseBlock(buffer);
        if (parsed !== undefined) yield parsed;
        return;
      }
    }
  } finally {
    reader.releaseLock();
  }
}

/** One SSE block → its JSON data, or undefined for comments, empty blocks and unparseable data. */
export function parseBlock(block: string): unknown {
  const data = block
    .split('\n')
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).replace(/^ /, ''))
    .join('\n');
  if (!data) return undefined;
  try {
    return JSON.parse(data) as unknown;
  } catch {
    return undefined;
  }
}
