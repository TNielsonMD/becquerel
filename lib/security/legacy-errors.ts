const validation = {
  request_fields: 'Check the request fields and required confirmation.',
  self_merge: 'A concept cannot be merged into itself.', canonical_target: 'Merge target must be a canonical concept.',
  alias_key: 'Alias must be a stable lowercase machine key.', concept_missing: 'Concept not found.',
  taxonomy_missing: 'Taxonomy value not found.', modality_required: 'Study types require a canonical modality.',
  modality_missing: 'Canonical modality not found.', canonical_conflict: 'A canonical value cannot be both included and excluded.',
  canonical_unknown: 'Select active canonical values for the requested dimension.', mapping_url: 'Use a valid Radiopaedia article URL.',
} as const;
/** Only application-created, fixed validation messages may cross the legacy boundary. */
export class LegacyValidationError extends Error {
  constructor(readonly code: keyof typeof validation) { super(validation[code]); }
}
export function legacyFailure(error: unknown, kind: 'preview' | 'mutation' | 'purge') {
  const headers = { 'Cache-Control': 'no-store' };
  if (error instanceof LegacyValidationError && Object.hasOwn(validation, error.code)) return Response.json({ error: validation[error.code] }, { status: 400, headers });
  // A known transactional RPC rejection is distinct from an unacknowledged commit.
  if (kind === 'purge' && typeof error === 'object' && error !== null && 'code' in error && error.code === 'P0001' && 'message' in error && error.message === 'Review event not found or already purged') return Response.json({ error: 'Review event not found or already purged' }, { status: 404, headers });
  console.warn(kind === 'preview' ? 'legacy_catalog_preview_failed' : 'legacy_catalog_mutation_uncertain');
  return Response.json({ error: kind === 'preview' ? 'Corpus preview is temporarily unavailable.' : 'The update may have completed. Refresh current data before another explicit action.', ...(kind === 'preview' ? {} : { code: 'mutation_uncertain' }) }, { status: 503, headers });
}

/** Parse before any database work; later parsing/transport errors remain uncertain. */
export async function legacyInput<T>(request: Request, schema: { parse(value: unknown): T }): Promise<T> {
  try { return schema.parse(await request.json()); } catch { throw new LegacyValidationError('request_fields'); }
}
