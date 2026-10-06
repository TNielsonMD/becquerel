export async function copyCurrentReport(report: string, clipboard?: Pick<Clipboard, 'writeText'>): Promise<'empty' | 'copied' | 'failed'> {
  if (!report.trim()) return 'empty';
  try {
    if (!clipboard) return 'failed';
    await clipboard.writeText(report);
    return 'copied';
  } catch { return 'failed'; }
}
