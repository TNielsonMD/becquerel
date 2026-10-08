import type { ReactNode } from 'react';
export function safeLink(value: string) {
  try { const url = new URL(value); return ['https:', 'http:'].includes(url.protocol) ? url.href : null; } catch { return null; }
}
function inline(text: string): ReactNode[] {
  const parts: ReactNode[] = []; const pattern = /(\*\*([^*]+)\*\*|\*([^*]+)\*|`([^`]+)`|\[([^\]]+)\]\(([^\s)]+)\))/g;
  let cursor = 0;
  for (const match of text.matchAll(pattern)) {
    parts.push(text.slice(cursor, match.index)); const key = match.index;
    if (match[2]) parts.push(<strong key={key}>{match[2]}</strong>);
    else if (match[3]) parts.push(<em key={key}>{match[3]}</em>);
    else if (match[4]) parts.push(<code key={key}>{match[4]}</code>);
    else { const href = safeLink(match[6]); parts.push(href ? <a key={key} href={href} target="_blank" rel="noreferrer">{match[5]}</a> : match[5]); }
    cursor = match.index! + match[0].length;
  }
  parts.push(text.slice(cursor)); return parts;
}
function tableCells(line: string): string[] {
  const cells: string[] = []; let cell = '', code = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '\\' && line[i + 1] === '|') { cell += '|'; i++; }
    else if (char === '`') { code = !code; cell += char; }
    else if (char === '|' && !code) { cells.push(cell.trim()); cell = ''; }
    else cell += char;
  }
  cells.push(cell.trim());
  if (line.trim().startsWith('|')) cells.shift();
  if (line.trim().endsWith('|')) cells.pop();
  return cells;
}
export function BecqiMarkdown({ content }: { content: string }) {
  const blocks: ReactNode[] = []; let paragraph: string[] = [], list: string[] = [], ordered = false;
  const lines = content.split('\n');
  function flush() { if (paragraph.length) { blocks.push(<p key={blocks.length}>{inline(paragraph.join('\n'))}</p>); paragraph = []; } if (list.length) { const items = list.map((line, i) => <li key={i}>{inline(line)}</li>); blocks.push(ordered ? <ol key={blocks.length}>{items}</ol> : <ul key={blocks.length}>{items}</ul>); list = []; } }
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    const header = tableCells(line);
    const separator = tableCells(lines[index + 1] ?? '');
    if (header.length > 1 && separator.length === header.length && separator.every(cell => /^:?-{3,}:?$/.test(cell))) {
      flush(); index++;
      const rows: string[][] = [];
      while (index + 1 < lines.length && lines[index + 1].includes('|') && lines[index + 1].trim()) rows.push(tableCells(lines[++index]));
      blocks.push(<div className="becqi-table-wrap" key={blocks.length}><table><thead><tr>{header.map((cell, i) => <th scope="col" key={i}>{inline(cell)}</th>)}</tr></thead><tbody>{rows.map((row, r) => <tr key={r}>{header.map((label, c) => <td key={c} data-label={label.replace(/[*`]/g, '')}>{inline(row[c] ?? '')}</td>)}</tr>)}</tbody></table></div>);
      continue;
    }
    if (/^\s*```/.test(line)) {
      flush(); const code: string[] = [];
      while (index + 1 < lines.length && !/^\s*```/.test(lines[index + 1])) code.push(lines[++index]);
      if (index + 1 < lines.length) index++;
      blocks.push(<pre key={blocks.length}><code>{code.join('\n')}</code></pre>); continue;
    }
    if (/^\s*>/.test(line)) {
      flush(); const quote = [line.replace(/^\s*>\s?/, '')];
      while (index + 1 < lines.length && /^\s*>/.test(lines[index + 1])) quote.push(lines[++index].replace(/^\s*>\s?/, ''));
      blocks.push(<blockquote key={blocks.length}><p>{inline(quote.join('\n'))}</p></blockquote>); continue;
    }
    const bullet = line.match(/^\s*(?:([-*])|\d+[.)])\s+(.+)$/);
    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (!line.trim()) flush();
    else if (heading) { flush(); const Heading = `h${Math.min(6, heading[1].length + 1)}` as 'h2' | 'h3' | 'h4' | 'h5' | 'h6'; blocks.push(<Heading key={blocks.length}>{inline(heading[2])}</Heading>); }
    else if (bullet) { if (paragraph.length || (list.length && ordered !== !bullet[1])) flush(); ordered = !bullet[1]; list.push(bullet[2]); }
    else { if (list.length) flush(); paragraph.push(line); }
  }
  flush(); return <div className="becqi-markdown">{blocks}</div>;
}
