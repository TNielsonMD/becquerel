# Becqi v1 benchmark

Model: gpt-6.1-sol; reasoning: medium.

In-process real Responses stream through final usage. Includes provider latency; excludes browser/network/auth/rate-limit/Library overhead. Synthetic PHI-free fixtures only. Output text is evaluated in memory and never written.

```json
{
  "n": 10,
  "successful": 10,
  "meanLatencyMs": 9095.3469251,
  "p50Ms": 6726.9857919999995,
  "p90Ms": 14663.210000000006,
  "p95Ms": 23805.501958,
  "meanFirstTextMs": 3010.082204100002,
  "meanInputTokens": 1078.9,
  "meanOutputTokens": 317.3,
  "meanCachedInputTokens": 0,
  "meanReasoningTokens": 33.1,
  "meanCostUsd": 0.0053308,
  "errorRate": 0,
  "clinicalChecksPassed": 9,
  "clinicalChecksTotal": 9
}
```

Pricing: existing model_pricing ledger. N=10 is a small baseline, not a clinical validation. Synthetic heuristics need radiologist review.
