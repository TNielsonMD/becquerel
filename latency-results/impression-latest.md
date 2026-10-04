# Becquerel Impression Only latency

Generated 2026-10-04T00:15:11.416Z. Synthetic reports only; no report content or model output is stored.

- Model: `gpt-6.1-sol`
- Reasoning: `medium`
- Requests: 50
- Mean: 2.628s
- P50: 2.396s
- P90: 3.981s
- P95: 4.294s
- Maximum: 5.775s
- Under 5 seconds: 48/50 (96.0%)
- Mean input tokens: 560.2
- Mean cached input tokens: 0.0
- Mean output tokens: 74.3
- Mean reasoning tokens: 12.0

## Measurement boundary

In-process production Impression service: model request, SDK parse, schema validation, and response postprocessing. Browser network and React render are not available in this harness, so clientEndToEndMs remains null per run.

## Full Review reference

Existing saved Full Review result: {"count":73,"mean":10737.812442931505,"median":9738.942207999993,"p50":9738.942207999993,"p75":13278.326082999993,"p90":18345.539374999993,"p95":21716.08870799991,"min":2954.9870409999858,"max":23610.52820900001,"standardDeviation":4955.078057447119}
