import { spawnSync, execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, mkdtempSync, mkdirSync, copyFileSync, symlinkSync, rmSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
// Source build in an isolated copy, with synthetic config, fonts and branding pixels.
// Four large binary branding blobs cannot be read by the connected UTF-8 GitHub
// transport. Their committed Git identities are preserved; visual asset QA is a gate.
const root = process.cwd(), destination = mkdtempSync(join(tmpdir(), 'becquerel-frontend-build-'));
const images = ['public/brand/becquerel-hero.png','public/brand/becquerel-mark.png','public/brand/becquerel-workflow.jpg','public/images/becqi-head.png'];
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADUlEQVQImWNgYGBgAAAABQABh6FO1AAAAABJRU5ErkJggg==', 'base64');
let status = 1;
try {
  const paths = execFileSync('git', ['ls-files','--cached','--others','--exclude-standard','-z'], {encoding:'utf8'}).split('\0').filter(Boolean);
  for (const path of new Set(paths)) {
    if (!existsSync(path)) continue;
    mkdirSync(dirname(join(destination,path)), {recursive:true}); copyFileSync(path, join(destination,path));
  }
  for (const path of images) if (!existsSync(join(destination,path))) {mkdirSync(dirname(join(destination,path)),{recursive:true});writeFileSync(join(destination,path),pixel);}
  symlinkSync(resolve('node_modules'),join(destination,'node_modules'),'dir');
  const env = { NODE_ENV:'production', NEXT_TELEMETRY_DISABLED:'1', TZ:'UTC', NEXT_PUBLIC_SUPABASE_URL:'https://frontend-build.invalid', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'synthetic-public-key', NEXT_PUBLIC_BECQUEREL_API_ORIGIN:'https://backend-build.invalid', NEXT_FONT_GOOGLE_MOCKED_RESPONSES:join(destination,'tests/migration/frontend/font-mock.cjs'), NODE_OPTIONS:`--import=${pathToFileURL(join(root,'tests/migration/helpers/offline-preload.mjs')).href}` };
  for (const key of ['PATH','HOME','TMPDIR','TMP','TEMP','LANG']) if(process.env[key]) env[key]=process.env[key];
  const result=spawnSync(process.execPath,[join(root,'node_modules/next/dist/bin/next'),'build','--webpack'],{cwd:destination,env,stdio:'inherit',timeout:120000});
  status=result.status===0&&!result.error?0:1;
} finally {rmSync(destination,{recursive:true,force:true});}
process.exitCode=status;
