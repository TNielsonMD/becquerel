import { build } from 'esbuild';
import { cp, mkdir, writeFile, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createRequire, isBuiltin } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('../', import.meta.url));
const output = new URL('./dist/', import.meta.url);
await mkdir(output, { recursive: true });
const result = await build({
  absWorkingDir: root,
  entryPoints: { server: 'backend/src/server.ts', backend: 'backend/src/lifecycle.ts' },
  outdir: 'backend/dist', outExtension: { '.js': '.cjs' },
  preserveSymlinks: true, bundle: true, platform: 'node', format: 'cjs', target: 'node24',
  tsconfig: 'backend/tsconfig.json', external: ['server-only'],
  metafile: true, legalComments: 'eof', logLevel: 'silent',
});
const inputs = Object.keys(result.metafile.inputs);
if (inputs.some(path => /(^|\/)(next|react|react-dom)(\/|$)|^app\/|^components\/|^tests\//.test(path))) throw new Error('Unexpected frontend/clinical runtime in backend build.');
for (const item of Object.values(result.metafile.outputs)) {
  for (const imported of item.imports) {
    if (imported.external && imported.path !== 'server-only' && !isBuiltin(imported.path)) throw new Error('Unpackaged runtime dependency.');
  }
}
// Retain the real package's conditional exports; do not replace the marker with a shim.
const marker = new URL('./node_modules/server-only/', output);
await mkdir(marker, { recursive: true });
for (const file of ['package.json', 'index.js', 'empty.js']) {
  const source = join(dirname(require.resolve('server-only')), file);
  await cp(pathToFileURL(source), new URL(file, marker));
}
await writeFile(new URL('package.json', output), JSON.stringify({ name: 'becquerel-backend', private: true, engines: { node: '>=24 <25' }, scripts: { start: 'node --conditions=react-server server.cjs' } }, null, 2) + '\n');
// Bind metadata to the actual executable bytes, including same-length rebuilds.
const runtimeSHA256 = Object.fromEntries(await Promise.all(['server.cjs', 'backend.cjs'].map(async name =>
  [name, createHash('sha256').update(await readFile(new URL(name, output))).digest('hex')])));
await writeFile(new URL('build-meta.json', output), JSON.stringify({ ...result.metafile, runtimeSHA256 }, null, 2) + '\n');
console.log('Backend built: backend/dist/server.cjs and backend/dist/backend.cjs (Node 24; server-only condition required).');
