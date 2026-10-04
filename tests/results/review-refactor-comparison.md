# LOW reasoning: Review refactor comparison

Model: gpt-5.6-sol. One before and one after run per case; no clinical quality assessment. Cache differences and service variability affect costs/latencies.

| Case | Metric | Before | After |
| --- | --- | ---: | ---: |
| chronic-pe-dyspnea-ground-glass | inputTokens | 2399 | 2306 |
| chronic-pe-dyspnea-ground-glass | cachedInputTokens | 1632 | 0 |
| chronic-pe-dyspnea-ground-glass | outputTokens | 679 | 760 |
| chronic-pe-dyspnea-ground-glass | reasoningTokens | 343 | 390 |
| chronic-pe-dyspnea-ground-glass | latencyMs | 22794 | 13565 |
| chronic-pe-dyspnea-ground-glass | Estimated USD | 0.017301 | 0.024424 |
| hypotension-negative-pe | inputTokens | 2487 | 2261 |
| hypotension-negative-pe | cachedInputTokens | 2484 | 1539 |
| hypotension-negative-pe | outputTokens | 1014 | 953 |
| hypotension-negative-pe | reasoningTokens | 378 | 516 |
| hypotension-negative-pe | latencyMs | 16686 | 14781 |
| hypotension-negative-pe | Estimated USD | 0.021286 | 0.022564 |
| trauma-rib-fractures-abdominal-wall-contusion | inputTokens | 2802 | 2663 |
| trauma-rib-fractures-abdominal-wall-contusion | cachedInputTokens | 1632 | 1539 |
| trauma-rib-fractures-abdominal-wall-contusion | outputTokens | 765 | 585 |
| trauma-rib-fractures-abdominal-wall-contusion | reasoningTokens | 506 | 373 |
| trauma-rib-fractures-abdominal-wall-contusion | latencyMs | 16424 | 11439 |
| trauma-rib-fractures-abdominal-wall-contusion | Estimated USD | 0.020633 | 0.016812 |

## Manual clinical comparison

Assess meaningful edits, required Second Look groups, and impression selection yourself. No presence matching or clinical equivalence is inferred. Before outputs include old Learn seeds; after outputs contain key/title descriptors only.

### chronic-pe-dyspnea-ground-glass

#### before

```json
{
  "secondLook": [
    {
      "feedbackKey": "chronic_pulmonary_emboli__right_heart_strain",
      "findingKey": "chronic_pulmonary_emboli",
      "associationKey": "right_heart_strain",
      "title": "Assess for right heart strain",
      "reason": "Given chronic calcified pulmonary emboli and cardiomegaly, re-check the RV/LV ratio, septal contour, and central pulmonary artery caliber for evidence of chronic pulmonary hypertension or right heart strain.",
      "priority": "medium",
      "confidence": "needs_image_confirmation"
    }
  ],
  "edits": [
    {
      "section": "Technique / report integrity",
      "category": "report_integrity",
      "severity": "medium",
      "confidence": "definite",
      "originalText": "Scan delay: BT sec.",
      "replacementText": "Replace “BT” with the actual bolus-tracking delay or remove the unresolved field.",
      "why": "The technique contains an unresolved template placeholder."
    }
  ],
  "impression": [
    "1. No acute pulmonary embolism. Chronic multifocal calcified segmental and subsegmental pulmonary emboli.",
    "2. New diffuse bilateral ground-glass pulmonary opacities, likely reflecting an acute infectious or inflammatory process.",
    "3. Multilocular 3.3 cm left ovarian cyst."
  ],
  "learnTopics": [
    {
      "topicKey": "chronic_thromboembolic_pulmonary_disease",
      "title": "Chronic thromboembolic pulmonary disease on CT",
      "relevance": "Calcified chronic pulmonary emboli warrant assessment for associated pulmonary hypertension and right heart changes.",
      "caseAssociations": [
        {
          "finding": "Calcified chronic pulmonary emboli",
          "status": "reported_present"
        },
        {
          "finding": "Right heart strain or pulmonary hypertension",
          "status": "review_if_relevant"
        }
      ]
    }
  ]
}
```

#### after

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

### hypotension-negative-pe

#### before

```json
{
  "secondLook": [
    {
      "feedbackKey": "renal_cystic_lesion__enhancement",
      "findingKey": "renal_cystic_lesion",
      "associationKey": "enhancement",
      "title": "Characterize the indeterminate renal lesions",
      "reason": "Recheck whether the lesions demonstrate unequivocal simple cyst features or enhancement/complexity; the current phrase “technically indeterminate renal cysts” is internally inconsistent and may affect follow-up recommendations.",
      "priority": "medium",
      "confidence": "needs_image_confirmation"
    },
    {
      "feedbackKey": "cirrhosis__portal_vein_thrombosis",
      "findingKey": "cirrhosis",
      "associationKey": "portal_vein_thrombosis",
      "title": "Confirm portal vein patency",
      "reason": "Given cirrhotic morphology, verify portal vein patency and review for other consequential manifestations of portal hypertension, particularly as the examination was performed for hypotension.",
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
      "replacementText": "Replace with the actual scan delay or remove this unresolved template field.",
      "why": "“bt sec” is an unresolved technique placeholder."
    },
    {
      "section": "Kidneys",
      "category": "contradiction",
      "severity": "medium",
      "confidence": "high",
      "originalText": "Scattered technically indeterminate renal cysts.",
      "replacementText": "Scattered technically indeterminate renal lesions.",
      "why": "Calling the lesions both indeterminate and cysts implies cystic characterization that has not been established. If simple cyst features are confirmed on image review, they should instead be described as cysts."
    },
    {
      "section": "Small bowel",
      "category": "terminology_error",
      "severity": "medium",
      "confidence": "high",
      "originalText": "Small bowel is normal in caliber with liquid stool throughout the majority.",
      "replacementText": "Small bowel is normal in caliber with fluid contents throughout the majority.",
      "why": "“Stool” is generally colonic terminology; within small bowel, “fluid contents” is the likely intended description."
    }
  ],
  "impression": [
    "1. No pulmonary embolism or other acute abnormality in the chest, abdomen, or pelvis to account for hypotension.",
    "2. Cirrhotic liver morphology.",
    "3. Scattered indeterminate renal lesions; correlate with image characterization.",
    "4. Severe coronary artery calcification."
  ],
  "learnTopics": [
    {
      "topicKey": "cirrhosis",
      "title": "Cirrhosis",
      "relevance": "Review clinically consequential manifestations and complications of cirrhosis on contrast-enhanced CT.",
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
          "finding": "portal vein thrombosis",
          "status": "review_if_relevant"
        }
      ]
    },
    {
      "topicKey": "renal_cystic_lesion",
      "title": "Cystic renal lesion",
      "relevance": "Distinguishing simple cysts from indeterminate renal lesions requires assessment of enhancement and complex features.",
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

#### after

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

### trauma-rib-fractures-abdominal-wall-contusion

#### before

```json
{
  "secondLook": [],
  "edits": [],
  "impression": [
    "1. Acute minimally displaced right anterolateral sixth through eighth rib fractures with overlying chest wall contusion. No pneumothorax or hemothorax.",
    "2. No acute traumatic injury in the abdomen, pelvis, thoracic spine, or lumbar spine.",
    "3. Distal common bile duct filling defect with mild upstream biliary dilation, likely partially obstructing choledocholithiasis.",
    "4. Severe coronary artery calcification and systemic atherosclerosis."
  ],
  "learnTopics": [
    {
      "topicKey": "coronary_artery_calcification",
      "title": "Coronary artery calcification",
      "relevance": "Severe coronary artery calcification indicates substantial atherosclerotic plaque burden, although calcium burden does not directly determine luminal stenosis.",
      "caseAssociations": [
        {
          "finding": "Severe coronary artery calcification",
          "status": "reported_present"
        }
      ]
    },
    {
      "topicKey": "choledocholithiasis",
      "title": "Choledocholithiasis on CT",
      "relevance": "A distal common bile duct filling defect with upstream dilation raises concern for partial biliary obstruction.",
      "caseAssociations": [
        {
          "finding": "Distal common bile duct filling defect with mild upstream dilation",
          "status": "reported_present"
        }
      ]
    }
  ]
}
```

#### after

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

