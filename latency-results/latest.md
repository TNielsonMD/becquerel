# R-AID Latency Map

Generated: 2026-10-02T18:33:23.332Z

No report, prompt, model output, or PHI is stored in these results.

## Current architecture

- Review: client -> /api/review -> auth -> integrity/knowledge preprocessing -> one Review model call -> schema validation/postprocessing -> atomic JSON response -> atomic render
- Learn: user opens Learn after Review -> /api/learn -> auth -> cache lookup -> zero or more sequential per-topic Learn generations on misses -> permission query -> catalog check -> concurrent Radiopaedia mapping plus concurrent per-topic embedding/RPC searches -> abstract query -> response -> atomic render
- Combined: Review and Learn are sequential in the current UI; Learn begins only when the user selects Learn after Review.

## Configuration

- Review model: `gpt-5.6-sol`
- Review reasoning: `medium`
- Learn model: `gpt-5.6-luna`
- Learn reasoning: `provider_default`

## Totals

| Workflow | Mean | P50 | P90 | P95 | Min | Max |
|---|---:|---:|---:|---:|---:|---:|
| Review | 11.149s | 10.006s | 14.363s | 16.048s | 6.045s | 30.086s |
| Learn | 7.215s | 3.164s | 13.654s | 13.966s | 1.889s | 23.978s |
| Combined | 16.735s | 14.966s | 27.459s | 33.091s | 6.045s | 34.971s |

## Stage statistics

| Stage | Calls | Mean | P50 | P90 | P95 |
|---|---:|---:|---:|---:|---:|
| workflow.review | 31 | 11.149s | 10.006s | 14.363s | 16.048s |
| review.sol_api_and_sdk_parse | 31 | 11.149s | 10.006s | 14.363s | 16.048s |
| learn.model_api_and_sdk_parse | 12 | 8.729s | 8.244s | 10.261s | 10.747s |
| workflow.learn | 24 | 7.215s | 3.164s | 13.654s | 13.966s |
| radiographics.per_topic_searches | 24 | 1.830s | 1.623s | 2.519s | 2.654s |
| radiographics.rpc_search | 29 | 1.569s | 1.455s | 2.032s | 2.168s |
| radiographics.embedding_api | 29 | 0.303s | 0.244s | 0.549s | 0.595s |
| learn.db.radiopaedia_permission | 24 | 0.280s | 0.269s | 0.349s | 0.371s |
| radiopaedia.db.mapping_refresh | 12 | 0.279s | 0.257s | 0.353s | 0.392s |
| radiopaedia.db.mapping_candidate_upsert | 12 | 0.279s | 0.244s | 0.302s | 0.607s |
| learn.canonical_topic_save | 12 | 0.267s | 0.253s | 0.311s | 0.337s |
| learn.db.canonical_topic_upsert | 12 | 0.267s | 0.252s | 0.311s | 0.337s |
| learn.db.canonical_topic_lookup | 23 | 0.250s | 0.237s | 0.274s | 0.275s |
| learn.cache_recheck | 12 | 0.237s | 0.236s | 0.257s | 0.268s |
| learn.suggested_reading.catalog_check | 24 | 0.217s | 0.199s | 0.297s | 0.344s |
| radiographics.abstract_retrieval | 24 | 0.148s | 0.125s | 0.173s | 0.286s |
| radiopaedia.db.mapping_lookup | 24 | 0.146s | 0.138s | 0.190s | 0.190s |
| learn.initial_cache_lookup | 24 | 0.121s | 0.000s | 0.274s | 0.275s |
| learn.topic_merge | 29 | 0.000s | 0.000s | 0.000s | 0.000s |
| review.preprocessing | 31 | 0.000s | 0.000s | 0.000s | 0.000s |
| learn.generated_topic_validation | 12 | 0.000s | 0.000s | 0.000s | 0.000s |
| learn.suggested_reading.mapping | 24 | 0.000s | 0.000s | 0.000s | 0.000s |
| review.postprocessing | 31 | 0.000s | 0.000s | 0.000s | 0.000s |
| learn.schema_validation | 12 | 0.000s | 0.000s | 0.000s | 0.000s |
| review.schema_validation | 31 | 0.000s | 0.000s | 0.000s | 0.000s |
| learn.descriptor_processing | 24 | 0.000s | 0.000s | 0.000s | 0.000s |

## Runs

| Fixture | State | Run | Trace | Review | Learn | Combined | Model calls | Error |
|---|---|---:|---|---:|---:|---:|---:|---|
| short-ct-abdomen-pelvis | cold | 0 | R-AID-LATENCY-ED64EC | 7.868s | 12.856s | 20.724s | 3 | — |
| short-ct-abdomen-pelvis | warm | 1 | R-AID-LATENCY-C60B3E | 7.376s | 3.164s | 10.541s | 2 | — |
| short-ct-abdomen-pelvis | warm | 2 | R-AID-LATENCY-0FDA37 | 9.296s | 9.637s | 18.934s | 3 | — |
| short-ct-abdomen-pelvis | warm | 3 | R-AID-LATENCY-26E676 | 11.370s | 2.146s | 13.516s | 2 | — |
| long-ct-abdomen-pelvis | warm | 1 | R-AID-LATENCY-CFA305 | 11.454s | 2.050s | 13.504s | 2 | — |
| long-ct-abdomen-pelvis | warm | 2 | R-AID-LATENCY-4BD9EB | 13.412s | 2.626s | 16.038s | 2 | — |
| long-ct-abdomen-pelvis | warm | 3 | R-AID-LATENCY-478152 | 14.145s | 1.980s | 16.125s | 2 | — |
| cta-chest | warm | 1 | R-AID-LATENCY-968BED | 11.250s | 10.972s | 22.222s | 3 | — |
| cta-chest | warm | 2 | R-AID-LATENCY-F8978A | 9.408s | 0.000s | 9.408s | 1 | — |
| cta-chest | warm | 3 | R-AID-LATENCY-EA22EA | 13.525s | 13.302s | 26.827s | 3 | — |
| cta-chest-abdomen-pelvis | warm | 1 | R-AID-LATENCY-19BE65 | 6.632s | 0.000s | 6.632s | 1 | — |
| cta-chest-abdomen-pelvis | warm | 2 | R-AID-LATENCY-E7C5B0 | 6.045s | 0.000s | 6.045s | 1 | — |
| cta-chest-abdomen-pelvis | warm | 3 | R-AID-LATENCY-25D35C | 7.675s | 0.000s | 7.675s | 1 | — |
| trauma-pan-scan | warm | 1 | R-AID-LATENCY-3F3014 | 8.903s | 2.411s | 11.314s | 2 | — |
| trauma-pan-scan | warm | 2 | R-AID-LATENCY-45675C | 7.603s | 2.193s | 9.796s | 2 | — |
| trauma-pan-scan | warm | 3 | R-AID-LATENCY-016F63 | 12.646s | 2.320s | 14.966s | 2 | — |
| abdominal-mri | warm | 1 | R-AID-LATENCY-812E71 | 8.287s | 13.654s | 21.941s | 3 | — |
| abdominal-mri | warm | 2 | R-AID-LATENCY-C26587 | 8.798s | 1.889s | 10.688s | 2 | — |
| abdominal-mri | warm | 3 | R-AID-LATENCY-4C6B55 | 9.448s | 2.185s | 11.633s | 2 | — |
| oncology-case | warm | 1 | R-AID-LATENCY-E7F9AA | 16.048s | 10.265s | 26.313s | 3 | — |
| oncology-case | warm | 2 | R-AID-LATENCY-8AB75E | 9.833s | 0.000s | 9.833s | 1 | — |
| oncology-case | warm | 3 | R-AID-LATENCY-602F82 | 10.006s | 0.000s | 10.006s | 1 | — |
| chest-case | warm | 1 | R-AID-LATENCY-2A4C1C | 13.847s | 13.966s | 27.813s | 4 | — |
| chest-case | warm | 2 | R-AID-LATENCY-DC4D39 | 10.993s | 23.978s | 34.971s | 5 | — |
| chest-case | warm | 3 | R-AID-LATENCY-0C9BA0 | 9.307s | 3.348s | 12.655s | 3 | — |
| musculoskeletal-case | warm | 1 | R-AID-LATENCY-CB1A92 | 10.166s | 11.284s | 21.450s | 3 | — |
| musculoskeletal-case | warm | 2 | R-AID-LATENCY-17DA4B | 8.685s | 10.223s | 18.908s | 3 | — |
| musculoskeletal-case | warm | 3 | R-AID-LATENCY-B05F5A | 11.224s | 0.000s | 11.224s | 1 | — |
| complex-multisystem-case | warm | 1 | R-AID-LATENCY-33EC27 | 15.930s | 11.528s | 27.459s | 4 | — |
| complex-multisystem-case | warm | 2 | R-AID-LATENCY-04AF53 | 30.086s | 3.005s | 33.091s | 3 | — |
| complex-multisystem-case | warm | 3 | R-AID-LATENCY-32D315 | 14.363s | 2.168s | 16.530s | 2 | — |

## Measurement limits

- The command runs the real server services in-process, so browser-to-server network and React rendering are not included in aggregate runs.
- Development UI instrumentation exposes client marks in window.__RAID_LATENCY_TRACES__ and Server-Timing headers for real browser measurements.
- OpenAI network transfer and provider inference cannot be separated; the model stage includes both plus SDK response parsing.

## Representative browser trace

| Workflow | First response | Full response | Render | First useful content | Local network/unattributed |
|---|---:|---:|---:|---:|---:|
| Review | 11.800s | 11.800s | 0.020s | 11.820s | 0.023s |
| Learn | 11.522s | 11.522s | 0.027s | 11.550s | 0.036s |

Review and Learn each arrive atomically. With Learn opened immediately after Review renders, representative combined useful time was 23.370s; human tab-click delay is excluded.

## Cold versus warm

- Cold: Review 7.868s, Learn 12.856s, combined 20.724s, 3 model calls.
- Warm (30 runs): Review mean 11.259s, p50 10.006s, p90 14.363s, p95 16.048s.
- Warm Learn invocations: mean 6.969s, p50 3.164s, p90 13.654s, p95 13.966s.
- Warm combined: mean 16.602s, p50 13.516s, p90 27.459s, p95 33.091s.

## Model and token map

| Call | Calls | Mean duration | Input | Cached input | Output | Reasoning | Total |
|---|---:|---:|---:|---:|---:|---:|---:|
| review.sol_api_and_sdk_parse | 31 | 11.149s | 55585 | 51417 | 22442 | 15701 | 78027 |
| learn.model_api_and_sdk_parse | 12 | 8.729s | 4004 | 0 | 7874 | 1007 | 11878 |
| radiographics.embedding_api | 29 | 0.303s | 169 | 0 | 0 | 0 | 169 |

## Top bottlenecks

1. Review Sol API plus SDK parse: 11.149s mean, 66.6% of combined mean — **CRITICAL**.
2. Learn model generation amortized over all 31 workflows: 3.379s, 20.2% — **CRITICAL**. On the 12 generation calls themselves, mean duration was 8.729s.
3. RadioGraphics per-topic search critical path: 1.830s mean on Learn requests, 25.4% of invoked Learn mean — **CRITICAL**.

Nested trace spans overlap, so database child spans are not added to parent totals. See the stage table for every measured query/RPC.

## Sequential dependencies

1. Review completes before Learn can be requested in the UI.
2. Review preprocessing -> one Sol call -> schema validation/postprocessing -> atomic response.
3. For each Learn cache miss: cache recheck -> Learn model generation -> validation -> database save; multiple misses are handled sequentially.
4. Radiopaedia permission -> catalog check -> per-topic searches; abstract retrieval waits for searches.

## Repeated work observed

- Every Learn request repeats permission and catalog-count queries.
- A cache miss causes a second canonical-topic lookup before generation.
- RadioGraphics performs an embedding and RPC per topic; calls are concurrent across topics.
- Missing Radiopaedia mappings perform lookup, upsert, and refresh.

## Potential optimization areas — not implemented

- Review inference and Learn generation.
- Sequential per-topic Learn misses.
- Repeated permission, catalog, and cache-recheck queries.
- Per-topic embedding/RPC retrieval and post-search abstract retrieval.
- Workflow scheduling if Learn should begin automatically.
