import ts from 'typescript';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';

const nonclinical = new Set(['/api/preferences', '/api/developer/members', '/api/developer/model-pricing']);
export type Destination = { file: string; line: number; caller: string; expression: string; urls: string[]; method: string; fingerprint: string; classification: string; future: string };
export function scanSource(file: string, source: string): Destination[] {
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, file.endsWith('tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const results: Destination[] = [];
  function visit(node: ts.Node) {
    if (ts.isCallExpression(node) && (ts.isIdentifier(node.expression) && node.expression.text === 'fetch' || ts.isPropertyAccessExpression(node.expression) && ['window', 'globalThis'].includes(node.expression.expression.getText(ast)) && node.expression.name.text === 'fetch')) {
      const argument = node.arguments[0];
      const urls = new Set<string>();
      function strings(value: ts.Node) { if (ts.isStringLiteralLike(value) && value.text.startsWith('/api/')) urls.add(value.text); ts.forEachChild(value, strings); }
      if (argument) strings(argument);
      let ancestor: ts.Node | undefined = node.parent; let caller = '<module>';
      while (ancestor) {
        if ((ts.isFunctionDeclaration(ancestor) || ts.isFunctionExpression(ancestor) || ts.isMethodDeclaration(ancestor)) && ancestor.name) { caller = ancestor.name.getText(ast); break; }
        if (ts.isVariableDeclaration(ancestor) && ts.isIdentifier(ancestor.name) && ancestor.initializer && (ts.isArrowFunction(ancestor.initializer) || ts.isFunctionExpression(ancestor.initializer))) { caller = ancestor.name.text; break; }
        ancestor = ancestor.parent;
      }
      const options = node.arguments[1];
      const methodNode = options && ts.isObjectLiteralExpression(options) ? options.properties.find(p => ts.isPropertyAssignment(p) && p.name.getText(ast) === 'method') : undefined;
      const method = methodNode && ts.isPropertyAssignment(methodNode) ? methodNode.initializer.getText(ast) : 'GET';
      const text = node.getText(ast).replace(/\s+/g, ' ');
      const expression = argument?.getText(ast) ?? '<missing>';
      const classification = urls.size && [...urls].every(url => nonclinical.has(url)) ? 'permitted-nonclinical' : 'clinical-or-dynamic-review-required';
      results.push({ file, line: ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1, caller, expression, urls: [...urls].sort(), method, fingerprint: createHash('sha256').update(file + '\0' + text).digest('hex'), classification, future: classification === 'permitted-nonclinical' ? 'Vercel permitted; Azure consolidation optional' : 'Direct browser to Azure; resolve dynamic endpoint before cutover' });
    }
    ts.forEachChild(node, visit);
  }
  visit(ast); return results;
}
function filesAt(path: string): string[] { return readdirSync(path, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? filesAt(join(path, entry.name)) : /\.tsx?$/.test(entry.name) ? [join(path, entry.name)] : []); }
export function collectInventory(): Destination[] {
  const files = ['app', 'components', 'lib'].flatMap(filesAt).sort();
  const sources = new Map(files.map(file => [file, readFileSync(file, 'utf8')]));
  const browser = new Set(files.filter(file => /^\s*['"]use client['"]/.test(sources.get(file)!)));
  const queue = [...browser];
  while (queue.length) {
    const file = queue.pop()!;
    const ast = ts.createSourceFile(file, sources.get(file)!, ts.ScriptTarget.Latest, true);
    for (const node of ast.statements) {
      if (!ts.isImportDeclaration(node) || node.importClause?.isTypeOnly || !ts.isStringLiteral(node.moduleSpecifier)) continue;
      if (node.importClause?.namedBindings && ts.isNamedImports(node.importClause.namedBindings) && !node.importClause.name && node.importClause.namedBindings.elements.every(e => e.isTypeOnly)) continue;
      const module = node.moduleSpecifier.text;
      const stem = module.startsWith('@/') ? module.slice(2) : module.startsWith('.') ? normalize(join(dirname(file), module)) : '';
      const dependency = [stem + '.ts', stem + '.tsx', join(stem, 'index.ts'), join(stem, 'index.tsx')].find(candidate => sources.has(candidate));
      if (dependency && !browser.has(dependency)) { browser.add(dependency); queue.push(dependency); }
    }
  }
  return [...browser].sort().flatMap(file => scanSource(file, sources.get(file)!));
}
export function newCalls(current: Destination[], baseline: Destination[]) {
  const remaining = new Map<string, number>();
  for (const item of baseline) remaining.set(item.fingerprint, (remaining.get(item.fingerprint) ?? 0) + 1);
  return current.filter(item => { const count = remaining.get(item.fingerprint) ?? 0; if (count) { remaining.set(item.fingerprint, count - 1); return false; } return true; });
}
if (process.argv[1]?.endsWith('migration-destinations.ts')) {
  const inventory = collectInventory();
  if (process.argv.includes('--write')) { writeFileSync('tests/migration/fixtures/known-browser-calls.json', JSON.stringify(inventory, null, 2) + '\n'); console.log(`Recorded ${inventory.length} existing browser fetch sites. Review every allowlist change.`); }
  else {
    const baseline = JSON.parse(readFileSync('tests/migration/fixtures/known-browser-calls.json', 'utf8'));
    const added = newCalls(inventory, baseline);
    console.log(`Known current fetch sites: ${inventory.length - added.length}; new/changed: ${added.length}. Current relative destinations are not migration compliance.`);
    if (added.length) { console.error(JSON.stringify(added, null, 2)); process.exitCode = 1; }
  }
}
