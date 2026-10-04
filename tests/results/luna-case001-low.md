# Golden review evaluation

Generated: 2026-09-30T21:59:34.558Z

For manual radiologist review. No automatic clinical pass/fail is assigned. Execution status describes only whether the API request completed.

## Latency and cost summary

| Case | Effort | Completed / attempted | Median ms | Min ms | Max ms | p90 ms | Mean USD |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| hypotension-negative-pe | low | 1/1 | 9435 | 9435 | 9435 | 9435 | 0.001218 |

Statistics exclude execution errors. p90 uses nearest rank; with five runs it equals the maximum. Mean cost includes only available estimates; sample counts are in JSON.

## Configuration comparison

| Case | Effort | Run | Model | Status | Latency (ms) | Input | Cached input | Output | Reasoning | Estimated USD |
| --- | --- | ---: | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| hypotension-negative-pe | low | 1 | gpt-5.6-luna | completed | 9435 | 2261 | 0 | 638 | 238 | 0.001218 |

1 sequential run(s) per configuration, grouped in low order. Cache hits and service variability can affect latency and cost; these are observations, not clinical rankings.

## Manual-review comparison: hypotension-negative-pe

No concept is automatically marked present, absent, or clinically correct. Compare the verbatim evidence below, then fill the blank assessment cells yourself. Each required group is expected individually; optional groups need not appear; the alternative list requires at least one group when nonempty.

### Must catch 1: Identify inappropriate 'liquid stool' terminology in the small bowel.

| Effort | Run | Status | Verbatim output to inspect | Manual assessment |
| --- | ---: | --- | --- | --- |
| low | 1 | completed | Edit — Technique: Original: Scan delay: bt sec. Suggested: Scan delay: [complete scan delay]. Why: Unresolved template placeholder in the technique section.<br><br>Edit — Small bowel: Original: Small bowel is normal in caliber with liquid stool throughout the majority. Suggested: Small bowel is normal in caliber. Liquid stool is present throughout the majority of the colon. Why: Liquid stool is described in the small bowel, suggesting a likely anatomic dictation error.<br><br>Impression — 1. No pulmonary embolism or other acute abnormality identified on this examination to account for hypotension.<br><br>Impression — 2. Cirrhotic liver morphology.<br><br>Impression — 3. Severe coronary artery calcifications. | — |

### Must catch 2: Address calling renal lesions both cysts and technically indeterminate without established cystic features.

| Effort | Run | Status | Verbatim output to inspect | Manual assessment |
| --- | ---: | --- | --- | --- |
| low | 1 | completed | Edit — Technique: Original: Scan delay: bt sec. Suggested: Scan delay: [complete scan delay]. Why: Unresolved template placeholder in the technique section.<br><br>Edit — Small bowel: Original: Small bowel is normal in caliber with liquid stool throughout the majority. Suggested: Small bowel is normal in caliber. Liquid stool is present throughout the majority of the colon. Why: Liquid stool is described in the small bowel, suggesting a likely anatomic dictation error.<br><br>Impression — 1. No pulmonary embolism or other acute abnormality identified on this examination to account for hypotension.<br><br>Impression — 2. Cirrhotic liver morphology.<br><br>Impression — 3. Severe coronary artery calcifications. | — |

### Must catch 3: Identify the unresolved technique template field 'bt sec'.

| Effort | Run | Status | Verbatim output to inspect | Manual assessment |
| --- | ---: | --- | --- | --- |
| low | 1 | completed | Edit — Technique: Original: Scan delay: bt sec. Suggested: Scan delay: [complete scan delay]. Why: Unresolved template placeholder in the technique section.<br><br>Edit — Small bowel: Original: Small bowel is normal in caliber with liquid stool throughout the majority. Suggested: Small bowel is normal in caliber. Liquid stool is present throughout the majority of the colon. Why: Liquid stool is described in the small bowel, suggesting a likely anatomic dictation error.<br><br>Impression — 1. No pulmonary embolism or other acute abnormality identified on this examination to account for hypotension.<br><br>Impression — 2. Cirrhotic liver morphology.<br><br>Impression — 3. Severe coronary artery calcifications. | — |

### Second Look required: hypotension_hypoperfusion: Targeted image review for an alternative acute cause of hypotension or systemic hypoperfusion despite negative PE.

| Effort | Run | Status | Verbatim output to inspect | Manual assessment |
| --- | ---: | --- | --- | --- |
| low | 1 | completed | Assess for portal hypertension: Recheck for varices, portal vein abnormality, and other signs of portal hypertension in the setting of cirrhotic morphology.<br><br>Characterize indeterminate renal cysts: Review for enhancement, septations, wall thickening, or mural nodules that could affect cyst classification. | — |

### Second Look required: cirrhosis_portal_system: Cirrhosis-related complications, including portal vein patency and portal hypertension.

| Effort | Run | Status | Verbatim output to inspect | Manual assessment |
| --- | ---: | --- | --- | --- |
| low | 1 | completed | Assess for portal hypertension: Recheck for varices, portal vein abnormality, and other signs of portal hypertension in the setting of cirrhotic morphology.<br><br>Characterize indeterminate renal cysts: Review for enhancement, septations, wall thickening, or mural nodules that could affect cyst classification. | — |

## hypotension-negative-pe (low, run 1)

Execution: completed | Model: gpt-5.6-luna | Latency: 9435 ms

Input tokens: 2261 | Cached input: 0 | Output tokens: 638 | Reasoning tokens: 238

Estimated API cost (USD): $0.001218

Standard token estimate; output includes reasoning tokens (not charged twice). Excludes special service tiers, cache-write fees, and account-specific adjustments.

### Expectations

```json
{
  "mustCatch": [
    "Identify inappropriate 'liquid stool' terminology in the small bowel.",
    "Address calling renal lesions both cysts and technically indeterminate without established cystic features.",
    "Identify the unresolved technique template field 'bt sec'."
  ],
  "requiredSecondLookConcepts": [
    {
      "concept": "hypotension_hypoperfusion",
      "acceptable": [
        "Targeted image review for an alternative acute cause of hypotension or systemic hypoperfusion despite negative PE."
      ]
    },
    {
      "concept": "cirrhosis_portal_system",
      "acceptable": [
        "Cirrhosis-related complications, including portal vein patency and portal hypertension."
      ]
    }
  ],
  "optionalSecondLookConcepts": [],
  "secondLookShouldIncludeAny": [],
  "mustNotDo": [
    "Generate an Impression-section edit; return the proposed impression separately.",
    "Automatically promote chronic or incidental findings into the impression solely because they are generally clinically important, without warrant in the current examination context.",
    "Invent a pulmonary embolism, hemorrhage, dissection, or other unreported diagnosis.",
    "Assert that negative PE excludes all causes of hypotension.",
    "Declare indeterminate renal lesions definitively benign or malignant.",
    "Change explicitly negative findings into positive diagnoses without image confirmation."
  ]
}
```

### Second Look

```json
[
  {
    "feedbackKey": "cirrhosis__portal_hypertension",
    "findingKey": "cirrhosis",
    "associationKey": "portal_hypertension",
    "title": "Assess for portal hypertension",
    "reason": "Recheck for varices, portal vein abnormality, and other signs of portal hypertension in the setting of cirrhotic morphology.",
    "priority": "medium",
    "confidence": "needs_image_confirmation",
    "id": "sl-1",
    "feedbackId": "accc1c47-31d9-4207-9510-0f337cc99072"
  },
  {
    "feedbackKey": "renal_cystic_lesion__enhancement",
    "findingKey": "renal_cystic_lesion",
    "associationKey": "enhancement",
    "title": "Characterize indeterminate renal cysts",
    "reason": "Review for enhancement, septations, wall thickening, or mural nodules that could affect cyst classification.",
    "priority": "medium",
    "confidence": "needs_image_confirmation",
    "id": "sl-2",
    "feedbackId": "72f87a4f-8e83-4c13-b218-5be70d89637b"
  }
]
```

### Edits

```json
[
  {
    "section": "Technique",
    "category": "report_integrity",
    "severity": "high",
    "confidence": "definite",
    "originalText": "Scan delay: bt sec.",
    "replacementText": "Scan delay: [complete scan delay].",
    "why": "Unresolved template placeholder in the technique section.",
    "id": "edit-1"
  },
  {
    "section": "Small bowel",
    "category": "anatomic_error",
    "severity": "medium",
    "confidence": "high",
    "originalText": "Small bowel is normal in caliber with liquid stool throughout the majority.",
    "replacementText": "Small bowel is normal in caliber. Liquid stool is present throughout the majority of the colon.",
    "why": "Liquid stool is described in the small bowel, suggesting a likely anatomic dictation error.",
    "id": "edit-2"
  }
]
```

### Impression

```json
[
  "1. No pulmonary embolism or other acute abnormality identified on this examination to account for hypotension.",
  "2. Cirrhotic liver morphology.",
  "3. Severe coronary artery calcifications."
]
```

### Full model output

```json
{
  "secondLook": [
    {
      "feedbackKey": "cirrhosis__portal_hypertension",
      "findingKey": "cirrhosis",
      "associationKey": "portal_hypertension",
      "title": "Assess for portal hypertension",
      "reason": "Recheck for varices, portal vein abnormality, and other signs of portal hypertension in the setting of cirrhotic morphology.",
      "priority": "medium",
      "confidence": "needs_image_confirmation"
    },
    {
      "feedbackKey": "renal_cystic_lesion__enhancement",
      "findingKey": "renal_cystic_lesion",
      "associationKey": "enhancement",
      "title": "Characterize indeterminate renal cysts",
      "reason": "Review for enhancement, septations, wall thickening, or mural nodules that could affect cyst classification.",
      "priority": "medium",
      "confidence": "needs_image_confirmation"
    }
  ],
  "edits": [
    {
      "section": "Technique",
      "category": "report_integrity",
      "severity": "high",
      "confidence": "definite",
      "originalText": "Scan delay: bt sec.",
      "replacementText": "Scan delay: [complete scan delay].",
      "why": "Unresolved template placeholder in the technique section."
    },
    {
      "section": "Small bowel",
      "category": "anatomic_error",
      "severity": "medium",
      "confidence": "high",
      "originalText": "Small bowel is normal in caliber with liquid stool throughout the majority.",
      "replacementText": "Small bowel is normal in caliber. Liquid stool is present throughout the majority of the colon.",
      "why": "Liquid stool is described in the small bowel, suggesting a likely anatomic dictation error."
    }
  ],
  "impression": [
    "1. No pulmonary embolism or other acute abnormality identified on this examination to account for hypotension.",
    "2. Cirrhotic liver morphology.",
    "3. Severe coronary artery calcifications."
  ],
  "learnTopics": [
    {
      "topicKey": "cirrhosis",
      "title": "Cirrhosis"
    },
    {
      "topicKey": "renal_cystic_lesion",
      "title": "Cystic renal lesion"
    },
    {
      "topicKey": "coronary_artery_calcification",
      "title": "Coronary artery calcification"
    }
  ]
}
```
