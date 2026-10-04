# R-AID Review Tail Latency Report

Generated 2026-10-02T19:14:35.754Z. Technical metadata only; no report text, prompts, clinical output, or PHI is stored.

## 1. Current baseline

| Mean | P50 | P75 | P90 | P95 | Max |
|---:|---:|---:|---:|---:|---:|
| 10.738s | 9.739s | 13.278s | 18.346s | 21.716s | 23.611s |

## 2. Target

P90 < 10 seconds. Current gap: 8.346s. 42/73 calls are below 10 seconds; at least 66 must be below target, requiring 24 additional calls to move below 10 seconds in this sample.

## 3. Slowest 10 requests

| Rank | Fixture | Total | Model | Input | Cached | Output | Reasoning | Chars | Retries | State |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| 1 | complex-multisystem-case | 23.611s | 23.610s | 1893 | 1890 | 1700 | 1255 | 652 | 0 | warm |
| 2 | abdominal-mri | 22.680s | 22.680s | 1808 | 1539 | 1743 | 1392 | 464 | 0 | warm |
| 3 | complex-multisystem-case | 22.394s | 22.394s | 1893 | 1890 | 1748 | 1240 | 652 | 0 | warm |
| 4 | complex-multisystem-case | 21.716s | 21.716s | 1893 | 1890 | 1472 | 1124 | 652 | 0 | warm |
| 5 | complex-multisystem-case | 20.258s | 20.258s | 1893 | 1890 | 1557 | 1034 | 652 | 0 | warm |
| 6 | complex-multisystem-case | 18.950s | 18.949s | 1893 | 1539 | 1307 | 853 | 652 | 0 | warm |
| 7 | long-ct-abdomen-pelvis | 18.364s | 18.364s | 1907 | 1904 | 1390 | 1015 | 762 | 0 | warm |
| 8 | trauma-pan-scan | 18.346s | 18.345s | 1950 | 1947 | 1394 | 1001 | 542 | 0 | warm |
| 9 | complex-multisystem-case | 18.316s | 18.316s | 1893 | 1890 | 1431 | 1029 | 652 | 0 | warm |
| 10 | oncology-case | 17.643s | 17.643s | 1740 | 1737 | 1173 | 971 | 452 | 0 | warm |

## 4. Rest versus slowest 10%

| Metric | Rest | Slowest 10% |
|---|---:|---:|
| P50 latency | 9.128s | 20.258s |
| Mean latency | 9.501s | 20.790s |
| Input tokens | 1780.4 | 1891.3 |
| Cached tokens | 1750.5 | 1811.1 |
| Output tokens | 628.3 | 1538.9 |
| Reasoning tokens | 444.3 | 1114.3 |
| Report characters | 477.2 | 628.5 |
| Model duration | 9.500s | 20.789s |
| Application overhead | 0.000s | 0.000s |
| Retries | 0.00 | 0.00 |

## 5. Token and report-length correlations

| Metric → latency | Pearson r |
|---|---:|
| reportCharactersToLatency | 0.464 |
| reportWordsToLatency | 0.360 |
| inputTokensToLatency | 0.331 |
| cachedInputTokensToLatency | 0.203 |
| outputTokensToLatency | 0.986 |
| reasoningTokensToLatency | 0.976 |
| totalTokensToLatency | 0.964 |

Correlation does not establish causation.

## 6. Same-input variance

| Fixture | Runs | Mean | P50 | P90 | P95 | Min | Max | Standard deviation |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| short-ct-abdomen-pelvis | 10 | 7.800s | 7.047s | 9.946s | 10.420s | 5.125s | 10.420s | 1.853s |
| oncology-case | 10 | 8.714s | 7.043s | 13.121s | 17.643s | 5.704s | 17.643s | 3.611s |
| complex-multisystem-case | 10 | 18.430s | 18.316s | 22.394s | 23.611s | 11.687s | 23.611s | 3.536s |

## 7. Retry and timeout evidence

- SDK default maximum retries: 2.
- SDK default timeout: 600 seconds.
- Observed retries: 0 across 0 requests.
- Observed timeouts: 0.
- Failed requests: 0.

## 8. Model versus application

The per-run model fraction and application overhead are included in JSON. The standalone runner cannot honestly supply authenticated browser network/render numbers for every call, so those fields remain null rather than being estimated. The prior representative browser Review trace measured roughly 23 ms local network/unattributed time and 20 ms render time.

## 9. Distribution and scatter plots

Open `review-tail-plots.html` for the histogram, token scatter plots, and fast/median/slow/extreme waterfalls.

## 10. Root cause assessment

The strongest supported explanation is **model-generated token volume, especially reasoning-token volume**, combined with case complexity and stochastic variation in how much reasoning the model generates.

- Reasoning tokens → latency: **r = 0.976**.
- Total output tokens → latency: **r = 0.986**.
- Visible output tokens excluding reasoning → latency: **r = 0.853**.
- Input tokens → latency: **r = 0.331**.
- Report characters → latency: **r = 0.464**.
- Slowest 10%: average **1,114 reasoning tokens** and **20.790s**.
- Remaining 90%: average **444 reasoning tokens** and **9.501s**.
- Mean model fraction: **99.996%** of measured Review-service duration.
- Retries, timeouts, and failures: **0**.

Identical-input variance shows that report complexity is not sufficient to explain the tail. It influences the distribution—the complex fixture was consistently slower—but repeated identical inputs still varied substantially. The tail is not caused by R-AID parsing, database work inside the Review service, SDK retry amplification, or timeout recovery.

## 11. Potential optimization levers — not implemented

| Rank | Lever | Likely P90 impact | Confidence | Quality tradeoff | Complexity |
|---:|---|---|---|---|---|
| 1 | Controlled lower reasoning-effort comparison | High | High | Possible clinical-quality loss; requires blinded review | Low |
| 2 | Reduce generated reasoning/output work while preserving required clinical content | High | High | Could omit useful nuance | Medium |
| 3 | Reduce prompt/context size | Low–medium | Medium | Could weaken study-specific guidance | Medium |
| 4 | Application/network changes | Low | High | Low | Varies |

## 12. Recommended next experiment

Run the identical 73-call synthetic Review benchmark at **low reasoning**, holding the model, prompt, schema, reports, and every other parameter fixed. Compare P90 and conduct blinded clinical-quality review against the medium outputs. This changes one meaningful variable and directly tests the mechanism most strongly associated with the observed tail.

## 13. Measurement boundary

The standalone sample includes the production Review service, model API call, SDK parsing, schema validation, and postprocessing. Per-run authenticated browser network and React rendering remain null rather than estimated. A separate representative browser trace measured approximately 23ms local network/unattributed overhead and 20ms React rendering; this is too small to explain the multi-second tail, but it was not imputed into the 73-call distribution.
