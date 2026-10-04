# Sol 5.6 Low-Reasoning Controlled Experiment

Quality review status: **pending manual radiologist review**. No automatic clinical winner is declared.

## Direct latency comparison

| Metric | Medium | Low | Change |
|---|---:|---:|---:|
| mean | 10737.81 | 7156.78 | -3.581s (-33.3%) |
| p50 | 9738.94 | 6407.17 | -3.332s (-34.2%) |
| p75 | 13278.33 | 8806.63 | -4.472s (-33.7%) |
| p90 | 18345.54 | 11611.39 | -6.734s (-36.7%) |
| p95 | 21716.09 | 11937.65 | -9.778s (-45.0%) |
| max | 23610.53 | 14949.35 | -8.661s (-36.7%) |
| min | 2954.99 | 3168.98 | 0.214s (7.2%) |
| standardDeviation | 4955.08 | 2648.31 | -2.307s (-46.6%) |
| under10Seconds | 42.00 | 63.00 | 0.021s (50.0%) |
| under10Percent | 57.53 | 86.30 | 0.029s (50.0%) |
| meanInputTokens | 1792.51 | 1792.51 | 0.000s (0.0%) |
| meanOutputTokens | 728.10 | 429.66 | -0.298s (-41.0%) |
| meanReasoningTokens | 517.71 | 241.95 | -0.276s (-53.3%) |
| meanVisibleOutputTokens | 210.38 | 187.71 | -0.023s (-10.8%) |

## P90 target

- Target: <10.000s
- Medium: 18.346s
- Low: 11.611s
- Low gap: 1.611s
- Medium under 10s: 42/73
- Low under 10s: 63/73
- Required: 66/73
- Low meets target: **NO**

## Slowest 10%

| Effort | Mean | P50 | P90 | Input | Output | Reasoning |
|---|---:|---:|---:|---:|---:|---:|
| Medium | 20.790s | 20.258s | 23.611s | 1891.3 | 1538.9 | 1114.3 |
| Low | 12.598s | 11.869s | 14.949s | 1883.9 | 820.0 | 437.1 |

## Same-input variance

| Fixture | Effort | Mean | P50 | P90 | Min | Max | Std dev |
|---|---|---:|---:|---:|---:|---:|---:|
| short-ct-abdomen-pelvis | medium | 7.800s | 7.047s | 9.946s | 5.125s | 10.420s | 1.853s |
| short-ct-abdomen-pelvis | low | 5.991s | 6.187s | 8.683s | 3.992s | 8.807s | 1.716s |
| oncology-case | medium | 8.714s | 7.043s | 13.121s | 5.704s | 17.643s | 3.611s |
| oncology-case | low | 5.352s | 5.725s | 6.272s | 3.169s | 6.410s | 1.022s |
| complex-multisystem-case | medium | 18.430s | 18.316s | 22.394s | 11.687s | 23.611s | 3.536s |
| complex-multisystem-case | low | 10.406s | 9.647s | 11.938s | 7.386s | 14.335s | 2.100s |

## Blinded clinical review

73 paired synthetic cases were randomized into Version A and B. Complete `blinded-review.html`; the comparison remains unscored until a radiologist reviews it.

## Configuration safety

Production remains `gpt-5.6-sol` with `medium` reasoning. Low was passed only as an experiment override.
