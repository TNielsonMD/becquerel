import { createBackend, parseHost, parsePort } from './lifecycle';
import type { Diagnostic } from './http';

const diagnostic = (value: Diagnostic) => console.info(JSON.stringify(value));

async function main() {
  const backend = createBackend({ diagnostic });
  await backend.listen(parsePort(process.env.PORT), parseHost(process.env.HOST));
  let stopping = false;
  const shutdown = () => {
    if (stopping) return;
    stopping = true;
    void backend.shutdown().then(({ forced }) => {
      process.off('SIGTERM', shutdown); process.off('SIGINT', shutdown);
      // A forced deadline must also bound SDK/third-party handles that lack abort.
      if (forced) process.exit(1);
      process.exitCode = 0;
    }, () => { diagnostic({ event: 'shutdown_forced' }); process.exit(1); });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}
void main().catch(() => { diagnostic({ event: 'startup_failed' }); process.exitCode = 1; });
