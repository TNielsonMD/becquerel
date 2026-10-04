# GPT-5.6 Luna reasoning-effort benchmark

Generated: 2026-09-30T22:19:52.208Z

- Total API calls: 45
- Model: `gpt-5.6-luna`
- Reasoning levels: low / medium / high
- Cases: 001 / 002 / 003
- Repetitions: 5 per case × reasoning combination

## Table 1 — Overall reasoning-effort comparison

| Effort | Runs completed/attempted | Mean latency (ms) | Median latency (ms) | Mean input tokens | Mean cached input tokens | Mean output tokens | Mean reasoning tokens | Mean estimated cost/report | Median estimated cost/report | Min cost | Max cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| LOW | 15/15 | 10328 | 9815 | 2410.0 | 2281.3 | 718.9 | 313.2 | $0.000934 | $0.000937 | $0.000540 | $0.001261 |
| MEDIUM | 15/15 | 12906 | 14006 | 2410.0 | 2130.8 | 1233.8 | 851.0 | $0.001579 | $0.001615 | $0.000737 | $0.002462 |
| HIGH | 15/15 | 46444 | 42928 | 2410.0 | 2130.8 | 4192.1 | 3795.1 | $0.005129 | $0.004781 | $0.001481 | $0.007373 |

## Table 2 — Case × reasoning comparison

| Case / effort | N | Median latency (ms) | Mean cost | Mean output tokens | Mean reasoning tokens | Cost SD | Execution failures |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 001 Low | 5 | 11953 | $0.001050 | 836.6 | 367.4 | $0.000200 | 0 |
| 001 Medium | 5 | 14167 | $0.001863 | 1492.8 | 988.4 | $0.000268 | 0 |
| 001 High | 5 | 63095 | $0.005538 | 4555.6 | 4029.6 | $0.001290 | 0 |
| 002 Low | 5 | 9516 | $0.000985 | 759.4 | 274.6 | $0.000142 | 0 |
| 002 Medium | 5 | 14071 | $0.001760 | 1358.8 | 887.6 | $0.000492 | 0 |
| 002 High | 5 | 39742 | $0.004798 | 3890.6 | 3518.2 | $0.000376 | 0 |
| 003 Low | 5 | 8063 | $0.000767 | 560.8 | 297.6 | $0.000296 | 0 |
| 003 Medium | 5 | 8997 | $0.001114 | 849.8 | 677.0 | $0.000307 | 0 |
| 003 High | 5 | 48225 | $0.005050 | 4130.2 | 3837.6 | $0.002344 | 0 |

## Table 3 — Cost per 1,000 reports

| Effort | Observed mean cost/report | Observed mean × 1,000 |
| --- | ---: | ---: |
| Low | $0.000934 | $0.934080 |
| Medium | $0.001579 | $1.579016 |
| High | $0.005129 | $5.129016 |

## Table 4 — Latency distribution

| Effort | Median (ms) | Mean (ms) | Observed p90 (ms) | Minimum (ms) | Maximum (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Low | 9815 | 10328 | 13568 | 6470 | 14602 |
| Medium | 14006 | 12906 | 15376 | 7238 | 21108 |
| High | 42928 | 46444 | 65170 | 13361 | 75771 |

Observed p90 is a benchmark statistic from 15 runs per reasoning level.

## Descriptive output consistency

Counts describe output shape only and do not assess clinical correctness.

| Case / effort | Avg Second Looks | Avg Edits | Avg Impression items | Schema-valid | Execution success |
| --- | ---: | ---: | ---: | ---: | ---: |
| 001 Low | 2.60 | 2.40 | 3.00 | 5/5 | 5/5 |
| 001 Medium | 2.80 | 2.40 | 3.00 | 5/5 | 5/5 |
| 001 High | 2.80 | 2.80 | 3.60 | 5/5 | 5/5 |
| 002 Low | 1.80 | 1.80 | 3.00 | 5/5 | 5/5 |
| 002 Medium | 2.40 | 1.80 | 2.80 | 5/5 | 5/5 |
| 002 High | 2.00 | 1.40 | 3.00 | 5/5 | 5/5 |
| 003 Low | 1.00 | 0.40 | 3.60 | 5/5 | 5/5 |
| 003 Medium | 0.40 | 0.00 | 3.40 | 5/5 | 5/5 |
| 003 High | 1.20 | 0.40 | 3.20 | 5/5 | 5/5 |

## Cache-aware cost context

Observed estimates use each run's reported cached-token count. Normalized uncached estimates price every input token at the uncached rate and are informational only.

| Effort | Observed mean cost | Normalized uncached mean cost |
| --- | ---: | ---: |
| Low | $0.000934 | $0.001345 |
| Medium | $0.001579 | $0.001963 |
| High | $0.005129 | $0.005513 |

## Manual-review output comparison

Frequencies describe generated outputs without assigning clinical quality or correctness.

### Golden Case 001

**LOW**

- Second Look themes: cirrhosis__portal_hypertension (5/5 runs); renal_cystic_lesion__bosniak_features (2/5 runs); renal_cystic_lesion__enhancement (2/5 runs); 4 additional one-run variants
- Edit section/category themes: technique — report_integrity (5/5 runs); small bowel — dictation_error (3/5 runs); kidneys — significant_clarity (2/5 runs); 2 additional one-run variants
- Impression statements: Cirrhotic liver morphology. (5/5 runs); No pulmonary embolism or other acute abnormality identified to account for hypotension. (3/5 runs); Severe coronary artery calcification. (3/5 runs); No pulmonary embolism or other acute thoracoabdominal abnormality identified to account for hypotension. (2/5 runs); Severe coronary artery calcifications. (2/5 runs)

**MEDIUM**

- Second Look themes: renal_cystic_lesion__bosniak_features (3/5 runs); cirrhosis__portal_hypertension (2/5 runs); cirrhosis__portal_vein_thrombosis (2/5 runs); 7 additional one-run variants
- Edit section/category themes: technique — report_integrity (5/5 runs); kidneys — terminology_error (2/5 runs); small bowel — anatomic_error (2/5 runs); small bowel — dictation_error (2/5 runs); 1 additional one-run variants
- Impression statements: Cirrhotic liver morphology. (4/5 runs); 11 additional one-run variants

**HIGH**

- Second Look themes: cirrhosis__portal_vein_thrombosis (3/5 runs); renal_cystic_lesion__bosniak_features (3/5 runs); cirrhosis__portal_hypertension (2/5 runs); renal_cystic_lesion__enhancement (2/5 runs); 4 additional one-run variants
- Edit section/category themes: small bowel — dictation_error (5/5 runs); kidneys — contradiction (2/5 runs); report_integrity — report_integrity (2/5 runs); technique — report_integrity (2/5 runs); 3 additional one-run variants
- Impression statements: No pulmonary embolism. (3/5 runs); Severe coronary artery calcifications. (3/5 runs); Cirrhotic liver morphology. (2/5 runs); 10 additional one-run variants

### Golden Case 002

**LOW**

- Second Look themes: chronic_pulmonary_emboli__right_heart_strain (4/5 runs); diffuse_ground_glass_opacities__pulmonary_edema (2/5 runs); 3 additional one-run variants
- Edit section/category themes: technique — report_integrity (5/5 runs)
- Impression statements: Cardiomegaly. (4/5 runs); New diffuse bilateral ground-glass opacities, concerning for an acute infectious or inflammatory process. (2/5 runs); 9 additional one-run variants

**MEDIUM**

- Second Look themes: bilateral_ground_glass_opacities__pulmonary_edema (3/5 runs); chronic_pulmonary_emboli__right_heart_strain (3/5 runs); diffuse_ground_glass_opacities__pulmonary_edema (2/5 runs); 4 additional one-run variants
- Edit section/category themes: report integrity — report_integrity (2/5 runs); technique — report_integrity (2/5 runs); 2 additional one-run variants
- Impression statements: Cardiomegaly. (4/5 runs); 10 additional one-run variants

**HIGH**

- Second Look themes: chronic_pulmonary_emboli__right_heart_strain (4/5 runs); diffuse_ground_glass_opacities__pulmonary_edema (3/5 runs); bilateral_ground_glass_opacities__pulmonary_edema (2/5 runs); 1 additional one-run variants
- Edit section/category themes: technique — report_integrity (5/5 runs); 1 additional one-run variants
- Impression statements: Cardiomegaly. (3/5 runs); No acute abdominopelvic abnormality. (2/5 runs); No acute pulmonary embolism. Redemonstrated multifocal calcified segmental and subsegmental pulmonary emboli, compatible with chronic emboli. (2/5 runs); 8 additional one-run variants

### Golden Case 003

**LOW**

- Second Look themes: distal_common_bile_duct_filling_defect__biliary_obstruction (3/5 runs); 2 additional one-run variants
- Edit section/category themes: report integrity — report_integrity (2/5 runs)
- Impression statements: Distal common bile duct filling defect with mild upstream biliary dilation, likely partially obstructing choledocholithiasis. (2/5 runs); No acute traumatic injury identified in the abdomen, pelvis, thoracic spine, or lumbar spine. (2/5 runs); 14 additional one-run variants

**MEDIUM**

- Second Look themes: varied across runs; 2 distinct themes appeared in 1/5 run each.
- Edit section/category themes: not generated in any run.
- Impression statements: Distal common bile duct filling defect with mild upstream biliary dilation, likely partially obstructing choledocholithiasis. (3/5 runs); No acute traumatic injury identified in the abdomen, pelvis, thoracic spine, or lumbar spine. (2/5 runs); 12 additional one-run variants

**HIGH**

- Second Look themes: varied across runs; 6 distinct themes appeared in 1/5 run each.
- Edit section/category themes: technique — report_integrity (2/5 runs)
- Impression statements: varied across runs; 16 distinct themes appeared in 1/5 run each.

Manual clinical review required.
