/** Resource buttons have catalog/provider provenance. Free-form Markdown does not.
 * Canonicalization protects navigation; it does not classify prose or verify publication existence. */
export type ResourceLinkSource = 'radiopaedia' | 'radiographics' | 'paper' | 'acr' | 'doi' | 'catalog';
// Existing RG TEAM manifest includes numeric RG/Radiology DOIs and two older forms.
const rsnaDoi = (doi: string) => /^10\.1148\/(?:rg\.?(?:\d+(?:si\d+)?|e\d+)|radiol\.\d+)$/i.test(doi) || ['10.1148/radiographics.20.suppl_1.g00oc19s135','10.1148/radiographics.22.3.g02ma19503'].includes(doi.toLowerCase());
const doiPattern = /^10\.\d{4,9}\/[a-z0-9][a-z0-9._;()/:+-]*$/i;
const acrPages = ['LI-RADS', 'PI-RADS', 'BI-RADS'].map(name => '/Clinical-Resources/Clinical-Tools-and-Reference/Reporting-and-Data-Systems/' + name);
acrPages.push('/Clinical-Resources/Clinical-Tools-and-Reference/Reporting-and-Data-Systems', '/Clinical-Resources/Clinical-Tools-and-Reference/Appropriateness-Criteria');
export function resourceLink(value: unknown, source: ResourceLinkSource, identity?: string): string | null {
  if (typeof value !== 'string' || !value || value.length > 2000 || /[\s\u0000-\u001f\u007f\\]/u.test(value) || /\/(?:\.{1,2})(?:\/|$)|%2e/i.test(value)) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    const path = decodeURIComponent(url.pathname);
    if (/[\s\u0000-\u001f\u007f%?#\\]/u.test(path)) return null;
    const accepts = (kind: ResourceLinkSource) => source === kind || source === 'catalog';
    if (accepts('radiopaedia') && ['radiopaedia.org', 'www.radiopaedia.org'].includes(url.hostname)) {
      const match = path.match(/^\/articles\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/i);
      return match && match[1].length <= 180 ? `https://radiopaedia.org/articles/${match[1].toLowerCase()}` : null;
    }
    if (accepts('paper') && url.hostname === 'pubmed.ncbi.nlm.nih.gov') {
      const match = path.match(/^\/(\d{1,9})\/?$/);
      return match && (!identity || match[1] === identity) ? `https://pubmed.ncbi.nlm.nih.gov/${match[1]}/` : null;
    }
    if ((accepts('doi') || accepts('radiographics')) && ['doi.org', 'dx.doi.org'].includes(url.hostname)) {
      const doi = path.slice(1);
      return doiPattern.test(doi) && (source !== 'radiographics' || rsnaDoi(doi)) && doi.length <= 200 ? `https://doi.org/${doi}` : null;
    }
    if (accepts('radiographics') && url.hostname === 'pubs.rsna.org') {
      const doi = path.replace(/^\/doi\/(?:abs\/|full\/|epdf\/)?/, '');
      return path.startsWith('/doi/') && doiPattern.test(doi) && rsnaDoi(doi) && doi.length <= 200 ? `https://pubs.rsna.org/doi/${doi}` : null;
    }
    if (accepts('acr') && url.hostname === 'acsearch.acr.org') {
      const match = path.match(/^\/docs\/(\d{1,9})\/Narrative\/?$/i);
      if (match) return `https://acsearch.acr.org/docs/${match[1]}/Narrative/`;
      const ids = url.searchParams.getAll('topicId');
      if (path === '/list/TopicNarrativePdf' && ids.length === 1 && /^\d{1,9}$/.test(ids[0])) return `https://acsearch.acr.org/list/TopicNarrativePdf?topicId=${ids[0]}`;
    }
    if (accepts('acr') && ['www.acr.org', 'acr.org'].includes(url.hostname)) {
      const known = acrPages.find(p => p.toLowerCase() === path.replace(/\/$/, '').toLowerCase());
      if (known) return `https://www.acr.org${known}`;
    }
    return null;
  } catch { return null; }
}
