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
export function BecqiMarkdown({ content }: { content: string }) {
  const blocks: ReactNode[] = []; let paragraph: string[] = [], list: string[] = [], ordered = false;
  function flush() { if (paragraph.length) { blocks.push(<p key={blocks.length}>{inline(paragraph.join('\n'))}</p>); paragraph = []; } if (list.length) { const items = list.map((line, i) => <li key={i}>{inline(line)}</li>); blocks.push(ordered ? <ol key={blocks.length}>{items}</ol> : <ul key={blocks.length}>{items}</ul>); list = []; } }
  for (const line of content.split('\n')) {
    const bullet = line.match(/^\s*(?:([-*])|\d+[.)])\s+(.+)$/);
    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (!line.trim()) flush();
    else if (heading) { flush(); const Heading = `h${Math.min(6, heading[1].length + 1)}` as 'h2' | 'h3' | 'h4' | 'h5' | 'h6'; blocks.push(<Heading key={blocks.length}>{inline(heading[2])}</Heading>); }
    else if (bullet) { if (paragraph.length || (list.length && ordered !== !bullet[1])) flush(); ordered = !bullet[1]; list.push(bullet[2]); }
    else { if (list.length) flush(); paragraph.push(line); }
  }
  flush(); return <div className="becqi-markdown">{blocks}</div>;
}
