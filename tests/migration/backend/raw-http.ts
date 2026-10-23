import assert from 'node:assert/strict';
import { connect, type Socket } from 'node:net';

export type HttpResult = { status: number; headers: Record<string, string>; body: unknown; text: string };
export function openHttp(port: number, text: string) {
  const socket = connect({ host: '127.0.0.1', port });
  const response = readResponse(socket);
  socket.once('connect', () => socket.write(text));
  return { socket, response };
}
export function readResponse(socket: Socket): Promise<HttpResult> {
  return new Promise((resolve, reject) => {
    let data = '';
    socket.setTimeout(5000, () => socket.destroy(new Error('Local HTTP test deadline exceeded.')));
    socket.on('data', chunk => { data += chunk.toString('latin1'); if (data.length > 128 * 1024) socket.destroy(new Error('Unexpectedly large test response.')); });
    socket.once('error', error => {
      // macOS can reset a connection after an early rejection of unread body bytes.
      // Accept only a fully framed response already received, never a partial result.
      const split = data.indexOf('\r\n\r\n');
      const length = split < 0 ? null : data.slice(0, split).match(/(?:^|\r\n)content-length: (\d+)/i);
      if (length && Buffer.byteLength(data.slice(split + 4)) === Number(length[1])) finish();
      else reject(error);
    });
    socket.once('close', () => {
      if (!socket.readableEnded) reject(new Error('Local HTTP connection closed before a complete response.'));
    });
    function finish() {
      try {
        const split = data.indexOf('\r\n\r\n');
        assert.ok(split >= 0, 'Expected a complete HTTP response');
        const lines = data.slice(0, split).split('\r\n');
        const status = Number(lines.shift()!.split(' ')[1]);
        const headers = Object.fromEntries(lines.map(line => { const i = line.indexOf(':'); return [line.slice(0, i).toLowerCase(), line.slice(i + 1).trim()]; }));
        let wire = data.slice(split + 4);
        if(headers['transfer-encoding']==='chunked'){
          let decoded='';for(;;){const end=wire.indexOf('\r\n');assert.ok(end>=0);const size=parseInt(wire.slice(0,end),16);assert.ok(Number.isFinite(size));wire=wire.slice(end+2);if(size===0)break;assert.ok(wire.length>=size+2);decoded+=wire.slice(0,size);wire=wire.slice(size+2);}wire=decoded;
        }
        const text=Buffer.from(wire,'latin1').toString('utf8');
        resolve({ status, headers, body: text ? headers['content-type']?.includes('ndjson')?text:JSON.parse(text) : null, text });
      } catch (error) { reject(error); }
    }
    socket.once('end', finish);
  });
}
export function request(port: number, path = '/health', headers: string[] = [], method = 'GET', body = '') {
  return openHttp(port, `${method} ${path} HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n${headers.length ? headers.join('\r\n') + '\r\n' : ''}\r\n${body}`).response;
}
