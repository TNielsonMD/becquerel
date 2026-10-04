# Durable Learn cache

`20261004130000_durable_learn_cache.sql` restores the `knowledge_topics` table already defined in `supabase/schema.sql`: `topic_key`, `title`, `content`, `created_at`, and `updated_at`. RLS is enabled; table privileges are revoked from PUBLIC, anon, and authenticated. The existing server repository uses the service-role key. No browser policies are added or existing policies changed.

The runtime cache code is unchanged. Lookup order remains process memory (including built-in topics), Supabase, then model generation for missing topics. Validated generic generated topics populate memory and are upserted to Supabase. Repository failures still preserve the existing generation and memory fallback. No report text or patient-specific output is stored.

## Verification

The migration was applied to the connected Supabase instance on October 4, 2026. Existing RLS policies and flags were compared before/after and remained identical. Live verification generated `renal_angiomyolipoma` when it was absent from the new table and confirmed valid durable content and actual priced model usage. A separate fresh Node process read it from Supabase with a model-call guard enabled: one durable read, one cache hit, zero model calls, zero model usage rows, and a complete $0 analytics cost. A third process confirmed `cirrhosis` remains a built-in memory hit without a database lookup. Normal-user select/insert/update/delete and anonymous reads were denied with permission errors.

Run `npm run test:learn-cache`, `npm run test:architecture` (including same-process concurrency), `npm run test:learn-workspace`, `npm run test:member-analytics`, and `npm run test:auth` for regression coverage.

To repeat the opt-in live test:

```sh
LEARN_CACHE_LIVE_VERIFY=true node --conditions=react-server --env-file=.env.local --import tsx scripts/verify-learn-cache-live.ts
```

The script uses existing developer and beta accounts, generates only a generic canonical topic, and persists test requests on the developer account. It does not print credentials or send login emails. Each generation, durable hit, and built-in hit runs in its own process. It chooses an uncached topic from a small safe list; after all candidates are cached, choose another canonical test topic rather than deleting valid cached content.

Cross-server simultaneous-generation coordination is intentionally deferred. Requests on separate servers can both miss before either saves; the existing upsert resolves storage conflicts but cannot prevent those duplicate model calls. Cache versioning, expiry, and invalidation behavior are also unchanged.
