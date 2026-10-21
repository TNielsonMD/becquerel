// Test-only fresh Node process; never loads configuration or reaches Supabase.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { resolve, basename, dirname } from 'node:path';
import { tmpdir } from 'node:os';
const directory = resolve(process.argv[2] ?? '');
if (dirname(directory) !== resolve(tmpdir()) || !basename(directory).startsWith('becquerel-transaction-')) throw new Error('Refusing non-test database directory.');
const { user, operation, rows, seen } = JSON.parse(readFileSync(0, 'utf8'));
const db = new PGlite(directory);
try {
  const result = await db.query("select persist_second_look_review($1,$2,'ct_abdomen','ct','abdomen','{}',$3::jsonb,$4::timestamptz) value", [user, operation, JSON.stringify(rows), seen]);
  process.stdout.write(JSON.stringify(result.rows[0].value));
} finally { await db.close(); }
