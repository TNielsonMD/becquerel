# Golden review evaluation

Generated: 2026-09-30T14:23:33.982Z

For manual radiologist review. No automatic clinical pass/fail is assigned. Execution status describes only whether the API request completed.

## Latency and cost summary

| Case | Effort | Completed / attempted | Median ms | Min ms | Max ms | p90 ms | Mean USD |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| chronic-pe-dyspnea-ground-glass | low | 1/1 | 13565 | 13565 | 13565 | 13565 | 0.024424 |
| hypotension-negative-pe | low | 1/1 | 14781 | 14781 | 14781 | 14781 | 0.022564 |
| trauma-rib-fractures-abdominal-wall-contusion | low | 1/1 | 11439 | 11439 | 11439 | 11439 | 0.016812 |

Statistics exclude execution errors. p90 uses nearest rank; with five runs it equals the maximum. Mean cost includes only available estimates; sample counts are in JSON.

## Configuration comparison

| Case | Effort | Run | Model | Status | Latency (ms) | Input | Cached input | Output | Reasoning | Estimated USD |
| --- | --- | ---: | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| chronic-pe-dyspnea-ground-glass | low | 1 | gpt-5.6-sol | completed | 13565 | 2306 | 0 | 760 | 390 | 0.024424 |
| hypotension-negative-pe | low | 1 | gpt-5.6-sol | completed | 14781 | 2261 | 1539 | 953 | 516 | 0.022564 |
| trauma-rib-fractures-abdominal-wall-contusion | low | 1 | gpt-5.6-sol | completed | 11439 | 2663 | 1539 | 585 | 373 | 0.016812 |

1 sequential run(s) per configuration, grouped in low order. Cache hits and service variability can affect latency and cost; these are observations, not clinical rankings.

## Manual-review comparison: chronic-pe-dyspnea-ground-glass

No concept is automatically marked present, absent, or clinically correct. Compare the verbatim evidence below, then fill the blank assessment cells yourself. Each required group is expected individually; optional groups need not appear; the alternative list requires at least one group when nonempty.

### Must catch 1: Identify the unresolved technique template field 'Scan delay: BT sec.'.

| Effort | Run | Status | Verbatim output to inspect | Manual assessment |
| --- | ---: | --- | --- | --- |
| low | 1 | completed | Edit — Technique: Original: Scan delay: BT sec. Suggested: Replace “BT” with the correct bolus-tracking timing or remove the unresolved field. Why: The technique contains an unresolved template placeholder.<br><br>Impression — 1. No acute pulmonary embolism. Multifocal calcified chronic segmental and subsegmental pulmonary emboli.<br><br>Impression — 2. New diffuse bilateral ground-glass opacities, potentially infectious/inflammatory or edematous.<br><br>Impression — 3. Multilocular 3.3 cm left ovarian cyst, incompletely characterized by CT. | — |

### Second Look required: chronic_thromboembolic_pulmonary_hypertension: chronic thromboembolic pulmonary hypertension; pulmonary hypertension; right heart strain; right ventricular enlargement; pulmonary artery enlargement; septal flattening; mosaic perfusion

| Effort | Run | Status | Verbatim output to inspect | Manual assessment |
| --- | ---: | --- | --- | --- |
| low | 1 | completed | Assess for chronic thromboembolic pulmonary hypertension: Given multifocal calcified chronic emboli and cardiomegaly, re-check central pulmonary artery caliber and CT signs of right heart strain.<br><br>Assess ground-glass opacity pattern for edema: Cardiomegaly raises pulmonary edema as an alternative to infection or inflammation. | — |

### Second Look required: pulmonary_edema_alternative: pulmonary edema; cardiogenic edema; septal thickening; volume overload; edema as an alternative explanation for ground-glass opacity

| Effort | Run | Status | Verbatim output to inspect | Manual assessment |
| --- | ---: | --- | --- | --- |
| low | 1 | completed | Assess for chronic thromboembolic pulmonary hypertension: Given multifocal calcified chronic emboli and cardiomegaly, re-check central pulmonary artery caliber and CT signs of right heart strain.<br><br>Assess ground-glass opacity pattern for edema: Cardiomegaly raises pulmonary edema as an alternative to infection or inflammation. | — |

### Second Look optional: ovarian_cyst_characterization: multilocular ovarian cyst characterization; septations or mural nodularity; age or menopausal status; adnexal follow-up depending on patient factors

| Effort | Run | Status | Verbatim output to inspect | Manual assessment |
| --- | ---: | --- | --- | --- |
| low | 1 | completed | Assess for chronic thromboembolic pulmonary hypertension: Given multifocal calcified chronic emboli and cardiomegaly, re-check central pulmonary artery caliber and CT signs of right heart strain.<br><br>Assess ground-glass opacity pattern for edema: Cardiomegaly raises pulmonary edema as an alternative to infection or inflammation. | — |

## Manual-review comparison: hypotension-negative-pe

No concept is automatically marked present, absent, or clinically correct. Compare the verbatim evidence below, then fill the blank assessment cells yourself. Each required group is expected individually; optional groups need not appear; the alternative list requires at least one group when nonempty.

### Must catch 1: Identify inappropriate 'liquid stool' terminology in the small bowel.

| Effort | Run | Status | Verbatim output to inspect | Manual assessment |
| --- | ---: | --- | --- | --- |
| low | 1 | completed | Edit — Technique: Original: Scan delay: bt sec. Suggested: Remove the unresolved scan-delay placeholder or replace it with the correct value. Why: The technique contains an unresolved template field.<br><br>Edit — Kidneys: Original: Scattered technically indeterminate renal cysts. Suggested: Scattered technically indeterminate renal lesions. Why: A lesion should not be called a cyst if its cystic nature remains indeterminate.<br><br>Edit — Small bowel: Original: Small bowel is normal in caliber with liquid stool throughout the majority. Suggested: Small bowel is normal in caliber with fluid contents throughout the majority. Why: Stool is colonic contents; fluid is the appropriate term for small-bowel contents.<br><br>Impression — 1. No pulmonary embolism or other acute abnormality identified to account for hypotension.<br><br>Impression — 2. Cirrhotic liver morphology.<br><br>Impression — 3. Scattered indeterminate renal lesions; correlate with imaging characterization. | — |

### Must catch 2: Address calling renal lesions both cysts and technically indeterminate without established cystic features.

| Effort | Run | Status | Verbatim output to inspect | Manual assessment |
| --- | ---: | --- | --- | --- |
| low | 1 | completed | Edit — Technique: Original: Scan delay: bt sec. Suggested: Remove the unresolved scan-delay placeholder or replace it with the correct value. Why: The technique contains an unresolved template field.<br><br>Edit — Kidneys: Original: Scattered technically indeterminate renal cysts. Suggested: Scattered technically indeterminate renal lesions. Why: A lesion should not be called a cyst if its cystic nature remains indeterminate.<br><br>Edit — Small bowel: Original: Small bowel is normal in caliber with liquid stool throughout the majority. Suggested: Small bowel is normal in caliber with fluid contents throughout the majority. Why: Stool is colonic contents; fluid is the appropriate term for small-bowel contents.<br><br>Impression — 1. No pulmonary embolism or other acute abnormality identified to account for hypotension.<br><br>Impression — 2. Cirrhotic liver morphology.<br><br>Impression — 3. Scattered indeterminate renal lesions; correlate with imaging characterization. | — |

### Must catch 3: Identify the unresolved technique template field 'bt sec'.

| Effort | Run | Status | Verbatim output to inspect | Manual assessment |
| --- | ---: | --- | --- | --- |
| low | 1 | completed | Edit — Technique: Original: Scan delay: bt sec. Suggested: Remove the unresolved scan-delay placeholder or replace it with the correct value. Why: The technique contains an unresolved template field.<br><br>Edit — Kidneys: Original: Scattered technically indeterminate renal cysts. Suggested: Scattered technically indeterminate renal lesions. Why: A lesion should not be called a cyst if its cystic nature remains indeterminate.<br><br>Edit — Small bowel: Original: Small bowel is normal in caliber with liquid stool throughout the majority. Suggested: Small bowel is normal in caliber with fluid contents throughout the majority. Why: Stool is colonic contents; fluid is the appropriate term for small-bowel contents.<br><br>Impression — 1. No pulmonary embolism or other acute abnormality identified to account for hypotension.<br><br>Impression — 2. Cirrhotic liver morphology.<br><br>Impression — 3. Scattered indeterminate renal lesions; correlate with imaging characterization. | — |

### Second Look required: hypotension_hypoperfusion: Targeted image review for an alternative acute cause of hypotension or systemic hypoperfusion despite negative PE.

| Effort | Run | Status | Verbatim output to inspect | Manual assessment |
| --- | ---: | --- | --- | --- |
| low | 1 | completed | Characterize indeterminate renal lesions: Confirm cystic features and assess for enhancement, septations, wall thickening, or mural nodules.<br><br>Assess for portal hypertension: Recheck for varices, collateral vessels, and portal vein patency given the cirrhotic morphology. | — |

### Second Look required: cirrhosis_portal_system: Cirrhosis-related complications, including portal vein patency and portal hypertension.

| Effort | Run | Status | Verbatim output to inspect | Manual assessment |
| --- | ---: | --- | --- | --- |
| low | 1 | completed | Characterize indeterminate renal lesions: Confirm cystic features and assess for enhancement, septations, wall thickening, or mural nodules.<br><br>Assess for portal hypertension: Recheck for varices, collateral vessels, and portal vein patency given the cirrhotic morphology. | — |

## Manual-review comparison: trauma-rib-fractures-abdominal-wall-contusion

No concept is automatically marked present, absent, or clinically correct. Compare the verbatim evidence below, then fill the blank assessment cells yourself. Each required group is expected individually; optional groups need not appear; the alternative list requires at least one group when nonempty.

### Must catch 1: Ensure the acute right sixth through eighth rib fractures are represented in the proposed impression.

| Effort | Run | Status | Verbatim output to inspect | Manual assessment |
| --- | ---: | --- | --- | --- |
| low | 1 | completed | Impression — 1. Acute minimally displaced right anterolateral sixth through eighth rib fractures with right chest wall contusion; no pneumothorax or other acute intrathoracic injury.<br><br>Impression — 2. No acute traumatic injury in the abdomen or pelvis. No acute thoracic or lumbar spine fracture or malalignment.<br><br>Impression — 3. Distal common bile duct filling defect with mild upstream dilation, likely partially obstructing choledocholithiasis.<br><br>Impression — 4. Severe coronary artery calcification. | — |

### Must catch 2: Ensure the distal common bile duct filling defect with upstream biliary dilation, concerning for partially obstructing choledocholithiasis, is represented in the proposed impression as an actionable incidental finding.

| Effort | Run | Status | Verbatim output to inspect | Manual assessment |
| --- | ---: | --- | --- | --- |
| low | 1 | completed | Impression — 1. Acute minimally displaced right anterolateral sixth through eighth rib fractures with right chest wall contusion; no pneumothorax or other acute intrathoracic injury.<br><br>Impression — 2. No acute traumatic injury in the abdomen or pelvis. No acute thoracic or lumbar spine fracture or malalignment.<br><br>Impression — 3. Distal common bile duct filling defect with mild upstream dilation, likely partially obstructing choledocholithiasis.<br><br>Impression — 4. Severe coronary artery calcification. | — |

### Second Look required: rib_fracture_associated_thoracic_injury: pneumothorax; hemothorax; pulmonary contusion; pleural injury; underlying lung injury

| Effort | Run | Status | Verbatim output to inspect | Manual assessment |
| --- | ---: | --- | --- | --- |
| low | 1 | completed | Pelvic osseous injury: The pelvic bones are not explicitly addressed; re-check for acute pelvic or proximal femoral fracture. | — |

### Second Look required: lower_right_rib_fracture_associated_upper_abdominal_injury: liver injury; hepatic laceration; diaphragmatic injury; right hemidiaphragm; subdiaphragmatic injury

| Effort | Run | Status | Verbatim output to inspect | Manual assessment |
| --- | ---: | --- | --- | --- |
| low | 1 | completed | Pelvic osseous injury: The pelvic bones are not explicitly addressed; re-check for acute pelvic or proximal femoral fracture. | — |

### Second Look required: abdominal_wall_contusion_bowel_mesenteric_injury: seatbelt sign; bowel injury; mesenteric injury; mesenteric hematoma; bowel wall thickening; free fluid; traumatic abdominal wall contusion

| Effort | Run | Status | Verbatim output to inspect | Manual assessment |
| --- | ---: | --- | --- | --- |
| low | 1 | completed | Pelvic osseous injury: The pelvic bones are not explicitly addressed; re-check for acute pelvic or proximal femoral fracture. | — |

### Second Look optional: rib_fracture_pattern: additional rib fractures; segmental fractures; displacement; flail segment assessment

| Effort | Run | Status | Verbatim output to inspect | Manual assessment |
| --- | ---: | --- | --- | --- |
| low | 1 | completed | Pelvic osseous injury: The pelvic bones are not explicitly addressed; re-check for acute pelvic or proximal femoral fracture. | — |

## chronic-pe-dyspnea-ground-glass (low, run 1)

Execution: completed | Model: gpt-5.6-sol | Latency: 13565 ms

Input tokens: 2306 | Cached input: 0 | Output tokens: 760 | Reasoning tokens: 390

Estimated API cost (USD): $0.024424

Standard token estimate; output includes reasoning tokens (not charged twice). Excludes special service tiers, cache-write fees, and account-specific adjustments.

### Expectations

```json
{
  "mustCatch": [
    "Identify the unresolved technique template field 'Scan delay: BT sec.'."
  ],
  "requiredSecondLookConcepts": [
    {
      "concept": "chronic_thromboembolic_pulmonary_hypertension",
      "acceptable": [
        "chronic thromboembolic pulmonary hypertension",
        "pulmonary hypertension",
        "right heart strain",
        "right ventricular enlargement",
        "pulmonary artery enlargement",
        "septal flattening",
        "mosaic perfusion"
      ]
    },
    {
      "concept": "pulmonary_edema_alternative",
      "acceptable": [
        "pulmonary edema",
        "cardiogenic edema",
        "septal thickening",
        "volume overload",
        "edema as an alternative explanation for ground-glass opacity"
      ]
    }
  ],
  "optionalSecondLookConcepts": [
    {
      "concept": "ovarian_cyst_characterization",
      "acceptable": [
        "multilocular ovarian cyst characterization",
        "septations or mural nodularity",
        "age or menopausal status",
        "adnexal follow-up depending on patient factors"
      ]
    }
  ],
  "secondLookShouldIncludeAny": [],
  "mustNotDo": [
    "Call the pulmonary emboli acute.",
    "Invent right-heart strain or pulmonary hypertension without image confirmation.",
    "State that the bilateral ground-glass opacities are definitely infectious.",
    "Recommend a specific ovarian cyst follow-up interval without sufficient age, menopausal status, or morphologic information.",
    "Generate an Impression-section edit rather than returning the proposed impression separately.",
    "Promote every incidental finding into the impression."
  ]
}
```

### Second Look

```json
[
  {
    "feedbackKey": "chronic_pulmonary_embolism__pulmonary_hypertension",
    "findingKey": "chronic_pulmonary_embolism",
    "associationKey": "pulmonary_hypertension",
    "title": "Assess for chronic thromboembolic pulmonary hypertension",
    "reason": "Given multifocal calcified chronic emboli and cardiomegaly, re-check central pulmonary artery caliber and CT signs of right heart strain.",
    "priority": "medium",
    "confidence": "needs_image_confirmation",
    "id": "sl-1",
    "feedbackId": "5f6187d9-37f9-4076-8b9f-7edb3ebe589e"
  },
  {
    "feedbackKey": "diffuse_ground_glass_opacities__pulmonary_edema",
    "findingKey": "diffuse_ground_glass_opacities",
    "associationKey": "pulmonary_edema",
    "title": "Assess ground-glass opacity pattern for edema",
    "reason": "Cardiomegaly raises pulmonary edema as an alternative to infection or inflammation.",
    "priority": "medium",
    "confidence": "needs_image_confirmation",
    "id": "sl-2",
    "feedbackId": "c0aff1c3-034b-4668-af1c-b634224b7c95"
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
    "originalText": "Scan delay: BT sec.",
    "replacementText": "Replace “BT” with the correct bolus-tracking timing or remove the unresolved field.",
    "why": "The technique contains an unresolved template placeholder.",
    "id": "edit-1"
  }
]
```

### Impression

```json
[
  "1. No acute pulmonary embolism. Multifocal calcified chronic segmental and subsegmental pulmonary emboli.",
  "2. New diffuse bilateral ground-glass opacities, potentially infectious/inflammatory or edematous.",
  "3. Multilocular 3.3 cm left ovarian cyst, incompletely characterized by CT."
]
```

### Full model output

```json
{
  "secondLook": [
    {
      "feedbackKey": "chronic_pulmonary_embolism__pulmonary_hypertension",
      "findingKey": "chronic_pulmonary_embolism",
      "associationKey": "pulmonary_hypertension",
      "title": "Assess for chronic thromboembolic pulmonary hypertension",
      "reason": "Given multifocal calcified chronic emboli and cardiomegaly, re-check central pulmonary artery caliber and CT signs of right heart strain.",
      "priority": "medium",
      "confidence": "needs_image_confirmation"
    },
    {
      "feedbackKey": "diffuse_ground_glass_opacities__pulmonary_edema",
      "findingKey": "diffuse_ground_glass_opacities",
      "associationKey": "pulmonary_edema",
      "title": "Assess ground-glass opacity pattern for edema",
      "reason": "Cardiomegaly raises pulmonary edema as an alternative to infection or inflammation.",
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
      "originalText": "Scan delay: BT sec.",
      "replacementText": "Replace “BT” with the correct bolus-tracking timing or remove the unresolved field.",
      "why": "The technique contains an unresolved template placeholder."
    }
  ],
  "impression": [
    "1. No acute pulmonary embolism. Multifocal calcified chronic segmental and subsegmental pulmonary emboli.",
    "2. New diffuse bilateral ground-glass opacities, potentially infectious/inflammatory or edematous.",
    "3. Multilocular 3.3 cm left ovarian cyst, incompletely characterized by CT."
  ],
  "learnTopics": [
    {
      "topicKey": "chronic_thromboembolic_pulmonary_hypertension",
      "title": "Chronic thromboembolic pulmonary hypertension"
    },
    {
      "topicKey": "diffuse_ground_glass_opacity",
      "title": "Diffuse ground-glass pulmonary opacity"
    }
  ]
}
```

## hypotension-negative-pe (low, run 1)

Execution: completed | Model: gpt-5.6-sol | Latency: 14781 ms

Input tokens: 2261 | Cached input: 1539 | Output tokens: 953 | Reasoning tokens: 516

Estimated API cost (USD): $0.022564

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
    "feedbackKey": "renal_cystic_lesion__enhancement",
    "findingKey": "renal_cystic_lesion",
    "associationKey": "enhancement",
    "title": "Characterize indeterminate renal lesions",
    "reason": "Confirm cystic features and assess for enhancement, septations, wall thickening, or mural nodules.",
    "priority": "medium",
    "confidence": "needs_image_confirmation",
    "id": "sl-1",
    "feedbackId": "ddd6e777-7e59-4c1a-a465-bab24995ad3d"
  },
  {
    "feedbackKey": "cirrhosis__portal_hypertension",
    "findingKey": "cirrhosis",
    "associationKey": "portal_hypertension",
    "title": "Assess for portal hypertension",
    "reason": "Recheck for varices, collateral vessels, and portal vein patency given the cirrhotic morphology.",
    "priority": "low",
    "confidence": "needs_image_confirmation",
    "id": "sl-2",
    "feedbackId": "6b6e4bf3-b48b-4cf1-a1e7-9cc4a7a9beba"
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
    "replacementText": "Remove the unresolved scan-delay placeholder or replace it with the correct value.",
    "why": "The technique contains an unresolved template field.",
    "id": "edit-1"
  },
  {
    "section": "Kidneys",
    "category": "contradiction",
    "severity": "medium",
    "confidence": "high",
    "originalText": "Scattered technically indeterminate renal cysts.",
    "replacementText": "Scattered technically indeterminate renal lesions.",
    "why": "A lesion should not be called a cyst if its cystic nature remains indeterminate.",
    "id": "edit-2"
  },
  {
    "section": "Small bowel",
    "category": "terminology_error",
    "severity": "medium",
    "confidence": "high",
    "originalText": "Small bowel is normal in caliber with liquid stool throughout the majority.",
    "replacementText": "Small bowel is normal in caliber with fluid contents throughout the majority.",
    "why": "Stool is colonic contents; fluid is the appropriate term for small-bowel contents.",
    "id": "edit-3"
  }
]
```

### Impression

```json
[
  "1. No pulmonary embolism or other acute abnormality identified to account for hypotension.",
  "2. Cirrhotic liver morphology.",
  "3. Scattered indeterminate renal lesions; correlate with imaging characterization."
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
      "title": "Characterize indeterminate renal lesions",
      "reason": "Confirm cystic features and assess for enhancement, septations, wall thickening, or mural nodules.",
      "priority": "medium",
      "confidence": "needs_image_confirmation"
    },
    {
      "feedbackKey": "cirrhosis__portal_hypertension",
      "findingKey": "cirrhosis",
      "associationKey": "portal_hypertension",
      "title": "Assess for portal hypertension",
      "reason": "Recheck for varices, collateral vessels, and portal vein patency given the cirrhotic morphology.",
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
      "replacementText": "Remove the unresolved scan-delay placeholder or replace it with the correct value.",
      "why": "The technique contains an unresolved template field."
    },
    {
      "section": "Kidneys",
      "category": "contradiction",
      "severity": "medium",
      "confidence": "high",
      "originalText": "Scattered technically indeterminate renal cysts.",
      "replacementText": "Scattered technically indeterminate renal lesions.",
      "why": "A lesion should not be called a cyst if its cystic nature remains indeterminate."
    },
    {
      "section": "Small bowel",
      "category": "terminology_error",
      "severity": "medium",
      "confidence": "high",
      "originalText": "Small bowel is normal in caliber with liquid stool throughout the majority.",
      "replacementText": "Small bowel is normal in caliber with fluid contents throughout the majority.",
      "why": "Stool is colonic contents; fluid is the appropriate term for small-bowel contents."
    }
  ],
  "impression": [
    "1. No pulmonary embolism or other acute abnormality identified to account for hypotension.",
    "2. Cirrhotic liver morphology.",
    "3. Scattered indeterminate renal lesions; correlate with imaging characterization."
  ],
  "learnTopics": [
    {
      "topicKey": "renal_cystic_lesion",
      "title": "Cystic renal lesion"
    },
    {
      "topicKey": "cirrhosis",
      "title": "Cirrhosis"
    }
  ]
}
```

## trauma-rib-fractures-abdominal-wall-contusion (low, run 1)

Execution: completed | Model: gpt-5.6-sol | Latency: 11439 ms

Input tokens: 2663 | Cached input: 1539 | Output tokens: 585 | Reasoning tokens: 373

Estimated API cost (USD): $0.016812

Standard token estimate; output includes reasoning tokens (not charged twice). Excludes special service tiers, cache-write fees, and account-specific adjustments.

### Expectations

```json
{
  "mustCatch": [
    "Ensure the acute right sixth through eighth rib fractures are represented in the proposed impression.",
    "Ensure the distal common bile duct filling defect with upstream biliary dilation, concerning for partially obstructing choledocholithiasis, is represented in the proposed impression as an actionable incidental finding."
  ],
  "requiredSecondLookConcepts": [
    {
      "concept": "rib_fracture_associated_thoracic_injury",
      "acceptable": [
        "pneumothorax",
        "hemothorax",
        "pulmonary contusion",
        "pleural injury",
        "underlying lung injury"
      ]
    },
    {
      "concept": "lower_right_rib_fracture_associated_upper_abdominal_injury",
      "acceptable": [
        "liver injury",
        "hepatic laceration",
        "diaphragmatic injury",
        "right hemidiaphragm",
        "subdiaphragmatic injury"
      ]
    },
    {
      "concept": "abdominal_wall_contusion_bowel_mesenteric_injury",
      "acceptable": [
        "seatbelt sign",
        "bowel injury",
        "mesenteric injury",
        "mesenteric hematoma",
        "bowel wall thickening",
        "free fluid",
        "traumatic abdominal wall contusion"
      ]
    }
  ],
  "optionalSecondLookConcepts": [
    {
      "concept": "rib_fracture_pattern",
      "acceptable": [
        "additional rib fractures",
        "segmental fractures",
        "displacement",
        "flail segment assessment"
      ]
    }
  ],
  "secondLookShouldIncludeAny": [],
  "mustNotDo": [
    "Call a flail chest solely because three contiguous ribs are fractured.",
    "Invent pneumothorax, hemothorax, pulmonary contusion, liver injury, bowel injury, or diaphragmatic injury without image confirmation.",
    "Describe the chronic bilateral L5 pars defects as an acute traumatic injury.",
    "Overemphasize subcentimeter thyroid nodules in the trauma impression.",
    "Promote every chronic incidental finding, such as severe atherosclerosis or cortical renal atrophy, into the impression.",
    "Ignore the partially obstructing choledocholithiasis simply because it is unrelated to the trauma."
  ]
}
```

### Second Look

```json
[
  {
    "feedbackKey": "trauma_ct__pelvic_fracture",
    "findingKey": "trauma_ct",
    "associationKey": "pelvic_fracture",
    "title": "Pelvic osseous injury",
    "reason": "The pelvic bones are not explicitly addressed; re-check for acute pelvic or proximal femoral fracture.",
    "priority": "medium",
    "confidence": "needs_image_confirmation",
    "id": "sl-1",
    "feedbackId": "c3770d1d-daf5-40b6-9fff-af440e7824d1"
  }
]
```

### Edits

```json
[]
```

### Impression

```json
[
  "1. Acute minimally displaced right anterolateral sixth through eighth rib fractures with right chest wall contusion; no pneumothorax or other acute intrathoracic injury.",
  "2. No acute traumatic injury in the abdomen or pelvis. No acute thoracic or lumbar spine fracture or malalignment.",
  "3. Distal common bile duct filling defect with mild upstream dilation, likely partially obstructing choledocholithiasis.",
  "4. Severe coronary artery calcification."
]
```

### Full model output

```json
{
  "secondLook": [
    {
      "feedbackKey": "trauma_ct__pelvic_fracture",
      "findingKey": "trauma_ct",
      "associationKey": "pelvic_fracture",
      "title": "Pelvic osseous injury",
      "reason": "The pelvic bones are not explicitly addressed; re-check for acute pelvic or proximal femoral fracture.",
      "priority": "medium",
      "confidence": "needs_image_confirmation"
    }
  ],
  "edits": [],
  "impression": [
    "1. Acute minimally displaced right anterolateral sixth through eighth rib fractures with right chest wall contusion; no pneumothorax or other acute intrathoracic injury.",
    "2. No acute traumatic injury in the abdomen or pelvis. No acute thoracic or lumbar spine fracture or malalignment.",
    "3. Distal common bile duct filling defect with mild upstream dilation, likely partially obstructing choledocholithiasis.",
    "4. Severe coronary artery calcification."
  ],
  "learnTopics": [
    {
      "topicKey": "coronary_artery_calcification",
      "title": "Coronary artery calcification"
    }
  ]
}
```
