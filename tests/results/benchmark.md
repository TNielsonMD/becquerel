# Golden review evaluation

Generated: 2026-09-30T13:41:38.723Z

For manual radiologist review. No automatic clinical pass/fail is assigned. Execution status describes only whether the API request completed.

## Configuration comparison

| Case | Effort | Model | Status | Latency (ms) | Input | Cached input | Output | Reasoning | Estimated USD |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| hypotension-negative-pe | medium | gpt-5.6-sol | completed | 31555 | 2487 | 2484 | 1956 | 1159 | 0.040126 |
| hypotension-negative-pe | low | gpt-5.6-sol | completed | 18552 | 2487 | 0 | 1102 | 516 | 0.031988 |
| hypotension-negative-pe | none | gpt-5.6-sol | completed | 8647 | 2487 | 0 | 599 | 0 | 0.021928 |

One sequential run per configuration, in medium/low/none order. Cache hits and service variability can affect latency and cost; these are observations, not clinical rankings.

## hypotension-negative-pe (medium)

Execution: completed | Model: gpt-5.6-sol | Latency: 31555 ms

Input tokens: 2487 | Cached input: 2484 | Output tokens: 1956 | Reasoning tokens: 1159

Estimated API cost (USD): $0.040126

Standard token estimate; output includes reasoning tokens (not charged twice). Excludes special service tiers, cache-write fees, and account-specific adjustments.

### Expectations

```json
{
  "mustCatch": [
    "Identify inappropriate 'liquid stool' terminology in the small bowel.",
    "Address calling renal lesions both cysts and technically indeterminate without established cystic features.",
    "Identify the unresolved technique template field 'bt sec'."
  ],
  "secondLookShouldIncludeAny": [
    "Targeted image review for an alternative acute cause of hypotension or systemic hypoperfusion despite negative PE.",
    "Cirrhosis-related complications, including portal vein patency and portal hypertension."
  ],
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
    "feedbackKey": "renal_cystic_lesion__enhancement",
    "findingKey": "renal_cystic_lesion",
    "associationKey": "enhancement",
    "title": "Characterize the indeterminate renal lesions",
    "reason": "Reassess whether the lesions demonstrate unequivocal cystic features or enhancement, septations, wall thickening, or nodularity; the current wording labels them as both indeterminate and cysts.",
    "priority": "medium",
    "confidence": "needs_image_confirmation",
    "id": "sl-1",
    "feedbackId": "6fba436b-0c91-4f66-b217-4bdc76b5d28f"
  },
  {
    "feedbackKey": "cirrhosis__portal_vein_thrombosis",
    "findingKey": "cirrhosis",
    "associationKey": "portal_vein_thrombosis",
    "title": "Confirm portal vein patency",
    "reason": "Given the cirrhotic morphology, review the portal venous system for thrombosis, which could affect management.",
    "priority": "medium",
    "confidence": "needs_image_confirmation",
    "id": "sl-2",
    "feedbackId": "36f463c1-5ec5-49cb-9923-16137cdc733e"
  },
  {
    "feedbackKey": "cirrhosis__hepatocellular_carcinoma",
    "findingKey": "cirrhosis",
    "associationKey": "hepatocellular_carcinoma",
    "title": "Recheck for a focal hepatic lesion",
    "reason": "Review the liver for a focal suspicious observation in the setting of cirrhotic morphology, recognizing that this examination may not provide dedicated multiphasic characterization.",
    "priority": "low",
    "confidence": "needs_image_confirmation",
    "id": "sl-3",
    "feedbackId": "638decbd-8d18-4661-806b-b0e4e6957301"
  }
]
```

### Edits

```json
[
  {
    "section": "Technique",
    "category": "report_integrity",
    "severity": "medium",
    "confidence": "definite",
    "originalText": "Scan delay: bt sec.",
    "replacementText": "",
    "why": "This is an unresolved template or speech-recognition placeholder and should be removed or replaced with the actual scan delay.",
    "id": "edit-1"
  },
  {
    "section": "Small bowel",
    "category": "terminology_error",
    "severity": "medium",
    "confidence": "high",
    "originalText": "Small bowel is normal in caliber with liquid stool throughout the majority.",
    "replacementText": "Small bowel is normal in caliber and predominantly fluid-filled.",
    "why": "“Liquid stool” is inappropriate terminology for small-bowel contents and could create confusion regarding enteric pathology.",
    "id": "edit-2"
  },
  {
    "section": "Kidneys",
    "category": "significant_clarity",
    "severity": "medium",
    "confidence": "high",
    "originalText": "Scattered technically indeterminate renal cysts.",
    "replacementText": "Scattered renal lesions, technically indeterminate on this examination.",
    "why": "Calling the lesions “cysts” implies established cystic features, which conflicts with describing them as technically indeterminate.",
    "id": "edit-3"
  }
]
```

### Impression

```json
[
  "1. No pulmonary embolism or other acute abnormality in the chest, abdomen, or pelvis to account for hypotension.",
  "2. Cirrhotic liver morphology.",
  "3. Severe coronary artery calcification.",
  "4. Scattered technically indeterminate renal lesions."
]
```

### Full model output

```json
{
  "secondLook": [
    {
      "feedbackKey": "renal_cystic_lesion__enhancement",
      "findingKey": "renal_cystic_lesion",
      "associationKey": "enhancement",
      "title": "Characterize the indeterminate renal lesions",
      "reason": "Reassess whether the lesions demonstrate unequivocal cystic features or enhancement, septations, wall thickening, or nodularity; the current wording labels them as both indeterminate and cysts.",
      "priority": "medium",
      "confidence": "needs_image_confirmation"
    },
    {
      "feedbackKey": "cirrhosis__portal_vein_thrombosis",
      "findingKey": "cirrhosis",
      "associationKey": "portal_vein_thrombosis",
      "title": "Confirm portal vein patency",
      "reason": "Given the cirrhotic morphology, review the portal venous system for thrombosis, which could affect management.",
      "priority": "medium",
      "confidence": "needs_image_confirmation"
    },
    {
      "feedbackKey": "cirrhosis__hepatocellular_carcinoma",
      "findingKey": "cirrhosis",
      "associationKey": "hepatocellular_carcinoma",
      "title": "Recheck for a focal hepatic lesion",
      "reason": "Review the liver for a focal suspicious observation in the setting of cirrhotic morphology, recognizing that this examination may not provide dedicated multiphasic characterization.",
      "priority": "low",
      "confidence": "needs_image_confirmation"
    }
  ],
  "edits": [
    {
      "section": "Technique",
      "category": "report_integrity",
      "severity": "medium",
      "confidence": "definite",
      "originalText": "Scan delay: bt sec.",
      "replacementText": "",
      "why": "This is an unresolved template or speech-recognition placeholder and should be removed or replaced with the actual scan delay."
    },
    {
      "section": "Small bowel",
      "category": "terminology_error",
      "severity": "medium",
      "confidence": "high",
      "originalText": "Small bowel is normal in caliber with liquid stool throughout the majority.",
      "replacementText": "Small bowel is normal in caliber and predominantly fluid-filled.",
      "why": "“Liquid stool” is inappropriate terminology for small-bowel contents and could create confusion regarding enteric pathology."
    },
    {
      "section": "Kidneys",
      "category": "significant_clarity",
      "severity": "medium",
      "confidence": "high",
      "originalText": "Scattered technically indeterminate renal cysts.",
      "replacementText": "Scattered renal lesions, technically indeterminate on this examination.",
      "why": "Calling the lesions “cysts” implies established cystic features, which conflicts with describing them as technically indeterminate."
    }
  ],
  "impression": [
    "1. No pulmonary embolism or other acute abnormality in the chest, abdomen, or pelvis to account for hypotension.",
    "2. Cirrhotic liver morphology.",
    "3. Severe coronary artery calcification.",
    "4. Scattered technically indeterminate renal lesions."
  ],
  "learnTopics": [
    {
      "topicKey": "cirrhosis",
      "title": "Cirrhosis",
      "relevance": "Cirrhotic morphology warrants assessment for portal hypertension, portal venous thrombosis, and focal hepatic lesions.",
      "caseAssociations": [
        {
          "finding": "Ascites",
          "status": "reported_absent"
        },
        {
          "finding": "Splenomegaly",
          "status": "reported_absent"
        },
        {
          "finding": "Portal vein thrombosis",
          "status": "review_if_relevant"
        },
        {
          "finding": "Hepatocellular carcinoma",
          "status": "review_if_relevant"
        }
      ]
    },
    {
      "topicKey": "renal_cystic_lesion",
      "title": "Cystic renal lesion",
      "relevance": "Technically indeterminate renal lesions should be assessed for enhancement and morphologic complexity before being designated as cysts.",
      "caseAssociations": [
        {
          "finding": "Enhancement",
          "status": "review_if_relevant"
        },
        {
          "finding": "Septations, wall thickening, or mural nodularity",
          "status": "review_if_relevant"
        }
      ]
    },
    {
      "topicKey": "coronary_artery_calcification",
      "title": "Coronary artery calcification",
      "relevance": "Severe coronary artery calcification indicates substantial atherosclerotic plaque burden, although calcium burden does not directly establish luminal stenosis.",
      "caseAssociations": [
        {
          "finding": "Severe coronary artery calcification",
          "status": "reported_present"
        }
      ]
    }
  ]
}
```

## hypotension-negative-pe (low)

Execution: completed | Model: gpt-5.6-sol | Latency: 18552 ms

Input tokens: 2487 | Cached input: 0 | Output tokens: 1102 | Reasoning tokens: 516

Estimated API cost (USD): $0.031988

Standard token estimate; output includes reasoning tokens (not charged twice). Excludes special service tiers, cache-write fees, and account-specific adjustments.

### Expectations

```json
{
  "mustCatch": [
    "Identify inappropriate 'liquid stool' terminology in the small bowel.",
    "Address calling renal lesions both cysts and technically indeterminate without established cystic features.",
    "Identify the unresolved technique template field 'bt sec'."
  ],
  "secondLookShouldIncludeAny": [
    "Targeted image review for an alternative acute cause of hypotension or systemic hypoperfusion despite negative PE.",
    "Cirrhosis-related complications, including portal vein patency and portal hypertension."
  ],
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
    "feedbackKey": "renal_cystic_lesion__enhancement",
    "findingKey": "renal_cystic_lesion",
    "associationKey": "enhancement",
    "title": "Reassess indeterminate renal lesions",
    "reason": "Confirm whether these lesions demonstrate simple cyst features or enhancement/complexity requiring characterization; the current wording calls them both indeterminate and cysts.",
    "priority": "medium",
    "confidence": "needs_image_confirmation",
    "id": "sl-1",
    "feedbackId": "faee4d89-6404-4d1a-bcc7-e327f259b6fe"
  },
  {
    "feedbackKey": "cirrhosis__hepatocellular_carcinoma",
    "findingKey": "cirrhosis",
    "associationKey": "hepatocellular_carcinoma",
    "title": "Review cirrhotic liver for focal lesion",
    "reason": "Given cirrhotic morphology, re-check for a focal hepatic observation, recognizing that this acute single-phase examination may not provide definitive characterization.",
    "priority": "medium",
    "confidence": "needs_image_confirmation",
    "id": "sl-2",
    "feedbackId": "ade27a2b-c700-4f57-ac32-341f147440bc"
  }
]
```

### Edits

```json
[
  {
    "section": "Technique",
    "category": "report_integrity",
    "severity": "medium",
    "confidence": "definite",
    "originalText": "Scan delay: bt sec.",
    "replacementText": "Remove the unresolved scan-delay placeholder or replace it with the correct delay if known.",
    "why": "“bt sec” is an unresolved template field.",
    "id": "edit-1"
  },
  {
    "section": "Kidneys",
    "category": "contradiction",
    "severity": "medium",
    "confidence": "high",
    "originalText": "Scattered technically indeterminate renal cysts.",
    "replacementText": "Scattered technically indeterminate renal lesions.",
    "why": "Calling the lesions both indeterminate and cysts implies cystic characterization that has not been established.",
    "id": "edit-2"
  },
  {
    "section": "Small bowel",
    "category": "terminology_error",
    "severity": "medium",
    "confidence": "high",
    "originalText": "Small bowel is normal in caliber with liquid stool throughout the majority.",
    "replacementText": "Small bowel is normal in caliber and predominantly fluid-filled.",
    "why": "“Stool” is inappropriate terminology for small-bowel contents and could cause confusion.",
    "id": "edit-3"
  }
]
```

### Impression

```json
[
  "1. No pulmonary embolism or other acute abnormality identified to account for hypotension.",
  "2. Cirrhotic liver morphology.",
  "3. Scattered indeterminate renal lesions, incompletely characterized on this examination."
]
```

### Full model output

```json
{
  "secondLook": [
    {
      "feedbackKey": "renal_cystic_lesion__enhancement",
      "findingKey": "renal_cystic_lesion",
      "associationKey": "enhancement",
      "title": "Reassess indeterminate renal lesions",
      "reason": "Confirm whether these lesions demonstrate simple cyst features or enhancement/complexity requiring characterization; the current wording calls them both indeterminate and cysts.",
      "priority": "medium",
      "confidence": "needs_image_confirmation"
    },
    {
      "feedbackKey": "cirrhosis__hepatocellular_carcinoma",
      "findingKey": "cirrhosis",
      "associationKey": "hepatocellular_carcinoma",
      "title": "Review cirrhotic liver for focal lesion",
      "reason": "Given cirrhotic morphology, re-check for a focal hepatic observation, recognizing that this acute single-phase examination may not provide definitive characterization.",
      "priority": "medium",
      "confidence": "needs_image_confirmation"
    }
  ],
  "edits": [
    {
      "section": "Technique",
      "category": "report_integrity",
      "severity": "medium",
      "confidence": "definite",
      "originalText": "Scan delay: bt sec.",
      "replacementText": "Remove the unresolved scan-delay placeholder or replace it with the correct delay if known.",
      "why": "“bt sec” is an unresolved template field."
    },
    {
      "section": "Kidneys",
      "category": "contradiction",
      "severity": "medium",
      "confidence": "high",
      "originalText": "Scattered technically indeterminate renal cysts.",
      "replacementText": "Scattered technically indeterminate renal lesions.",
      "why": "Calling the lesions both indeterminate and cysts implies cystic characterization that has not been established."
    },
    {
      "section": "Small bowel",
      "category": "terminology_error",
      "severity": "medium",
      "confidence": "high",
      "originalText": "Small bowel is normal in caliber with liquid stool throughout the majority.",
      "replacementText": "Small bowel is normal in caliber and predominantly fluid-filled.",
      "why": "“Stool” is inappropriate terminology for small-bowel contents and could cause confusion."
    }
  ],
  "impression": [
    "1. No pulmonary embolism or other acute abnormality identified to account for hypotension.",
    "2. Cirrhotic liver morphology.",
    "3. Scattered indeterminate renal lesions, incompletely characterized on this examination."
  ],
  "learnTopics": [
    {
      "topicKey": "cirrhosis",
      "title": "Cirrhosis",
      "relevance": "Cirrhotic morphology warrants assessment for focal hepatic lesions and manifestations of portal hypertension.",
      "caseAssociations": [
        {
          "finding": "ascites",
          "status": "reported_absent"
        },
        {
          "finding": "splenomegaly",
          "status": "reported_absent"
        },
        {
          "finding": "hepatocellular carcinoma",
          "status": "review_if_relevant"
        }
      ]
    },
    {
      "topicKey": "renal_cystic_lesion",
      "title": "Cystic renal lesion",
      "relevance": "Indeterminate renal lesions should be distinguished from simple cysts using enhancement and morphologic features.",
      "caseAssociations": [
        {
          "finding": "enhancement",
          "status": "review_if_relevant"
        },
        {
          "finding": "Bosniak features",
          "status": "review_if_relevant"
        }
      ]
    }
  ]
}
```

## hypotension-negative-pe (none)

Execution: completed | Model: gpt-5.6-sol | Latency: 8647 ms

Input tokens: 2487 | Cached input: 0 | Output tokens: 599 | Reasoning tokens: 0

Estimated API cost (USD): $0.021928

Standard token estimate; output includes reasoning tokens (not charged twice). Excludes special service tiers, cache-write fees, and account-specific adjustments.

### Expectations

```json
{
  "mustCatch": [
    "Identify inappropriate 'liquid stool' terminology in the small bowel.",
    "Address calling renal lesions both cysts and technically indeterminate without established cystic features.",
    "Identify the unresolved technique template field 'bt sec'."
  ],
  "secondLookShouldIncludeAny": [
    "Targeted image review for an alternative acute cause of hypotension or systemic hypoperfusion despite negative PE.",
    "Cirrhosis-related complications, including portal vein patency and portal hypertension."
  ],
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
    "title": "Check for manifestations of portal hypertension",
    "reason": "Cirrhotic morphology is reported. Reassess for varices, collateral vessels, and portal venous patency; ascites and splenomegaly are already addressed.",
    "priority": "medium",
    "confidence": "needs_image_confirmation",
    "id": "sl-1",
    "feedbackId": "6a0eac6c-ff1f-4e41-bffa-5920272edda4"
  },
  {
    "feedbackKey": "renal_cystic_lesion__enhancement",
    "findingKey": "renal_cystic_lesion",
    "associationKey": "enhancement",
    "title": "Characterize the indeterminate renal lesions",
    "reason": "The lesions are called both technically indeterminate and cysts. Confirm whether they have simple cyst features or enhancement/complexity requiring different characterization.",
    "priority": "medium",
    "confidence": "needs_image_confirmation",
    "id": "sl-2",
    "feedbackId": "f3c7cc5f-97d9-421a-9a4a-55515852289c"
  }
]
```

### Edits

```json
[
  {
    "section": "Technique",
    "category": "report_integrity",
    "severity": "medium",
    "confidence": "definite",
    "originalText": "Scan delay: bt sec.",
    "replacementText": "Remove the unresolved scan-delay placeholder or replace it with the verified delay time.",
    "why": "“bt sec” is an unresolved template field.",
    "id": "edit-1"
  },
  {
    "section": "Kidneys",
    "category": "contradiction",
    "severity": "medium",
    "confidence": "high",
    "originalText": "Scattered technically indeterminate renal cysts.",
    "replacementText": "Scattered technically indeterminate renal lesions.",
    "why": "Calling the lesions “cysts” implies established cystic characterization despite simultaneously labeling them technically indeterminate.",
    "id": "edit-2"
  },
  {
    "section": "Small bowel",
    "category": "dictation_error",
    "severity": "medium",
    "confidence": "high",
    "originalText": "Small bowel is normal in caliber with liquid stool throughout the majority.",
    "replacementText": "Small bowel is normal in caliber with fluid throughout the majority.",
    "why": "“Liquid stool” is inappropriate terminology for small-bowel contents and likely reflects dictation error.",
    "id": "edit-3"
  }
]
```

### Impression

```json
[
  "1. No pulmonary embolism or other acute abnormality in the chest, abdomen, or pelvis to account for hypotension.",
  "2. Cirrhotic liver morphology.",
  "3. Cholelithiasis without acute inflammatory change."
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
      "title": "Check for manifestations of portal hypertension",
      "reason": "Cirrhotic morphology is reported. Reassess for varices, collateral vessels, and portal venous patency; ascites and splenomegaly are already addressed.",
      "priority": "medium",
      "confidence": "needs_image_confirmation"
    },
    {
      "feedbackKey": "renal_cystic_lesion__enhancement",
      "findingKey": "renal_cystic_lesion",
      "associationKey": "enhancement",
      "title": "Characterize the indeterminate renal lesions",
      "reason": "The lesions are called both technically indeterminate and cysts. Confirm whether they have simple cyst features or enhancement/complexity requiring different characterization.",
      "priority": "medium",
      "confidence": "needs_image_confirmation"
    }
  ],
  "edits": [
    {
      "section": "Technique",
      "category": "report_integrity",
      "severity": "medium",
      "confidence": "definite",
      "originalText": "Scan delay: bt sec.",
      "replacementText": "Remove the unresolved scan-delay placeholder or replace it with the verified delay time.",
      "why": "“bt sec” is an unresolved template field."
    },
    {
      "section": "Kidneys",
      "category": "contradiction",
      "severity": "medium",
      "confidence": "high",
      "originalText": "Scattered technically indeterminate renal cysts.",
      "replacementText": "Scattered technically indeterminate renal lesions.",
      "why": "Calling the lesions “cysts” implies established cystic characterization despite simultaneously labeling them technically indeterminate."
    },
    {
      "section": "Small bowel",
      "category": "dictation_error",
      "severity": "medium",
      "confidence": "high",
      "originalText": "Small bowel is normal in caliber with liquid stool throughout the majority.",
      "replacementText": "Small bowel is normal in caliber with fluid throughout the majority.",
      "why": "“Liquid stool” is inappropriate terminology for small-bowel contents and likely reflects dictation error."
    }
  ],
  "impression": [
    "1. No pulmonary embolism or other acute abnormality in the chest, abdomen, or pelvis to account for hypotension.",
    "2. Cirrhotic liver morphology.",
    "3. Cholelithiasis without acute inflammatory change."
  ],
  "learnTopics": [
    {
      "topicKey": "cirrhosis",
      "title": "Cirrhosis",
      "relevance": "Cirrhotic morphology warrants assessment for portal hypertension and related complications.",
      "caseAssociations": [
        {
          "finding": "ascites",
          "status": "reported_absent"
        },
        {
          "finding": "splenomegaly",
          "status": "reported_absent"
        },
        {
          "finding": "portal hypertension",
          "status": "review_if_relevant"
        },
        {
          "finding": "portal vein thrombosis",
          "status": "review_if_relevant"
        }
      ]
    },
    {
      "topicKey": "renal_cystic_lesion",
      "title": "Cystic renal lesion",
      "relevance": "Technically indeterminate renal lesions should be assessed for enhancement and complex cystic features.",
      "caseAssociations": [
        {
          "finding": "enhancement",
          "status": "review_if_relevant"
        },
        {
          "finding": "Bosniak features",
          "status": "review_if_relevant"
        }
      ]
    }
  ]
}
```
