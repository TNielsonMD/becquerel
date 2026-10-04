export type ReconciliationFixture = { id: string; report: string; expectAlert: boolean };

export const RECONCILIATION_FIXTURES: ReconciliationFixture[] = [
  { id: "absent-organ", expectAlert: true, report: "EXAM: CT abdomen. FINDINGS: Gallbladder is surgically absent. Elsewhere, gallbladder wall thickening and pericholecystic inflammatory change are consistent with acute cholecystitis." },
  { id: "pe-positive-negative", expectAlert: true, report: "EXAM: CTA chest. FINDINGS: No pulmonary embolism. Acute segmental pulmonary embolus is present in the right lower lobe." },
  { id: "major-laterality", expectAlert: true, report: "EXAM: CT abdomen. FINDINGS: A dominant 5 cm left renal mass is present. The same dominant lesion is subsequently described as right renal cell carcinoma." },
  { id: "ordinary-uncertainty", expectAlert: false, report: "EXAM: CT abdomen. FINDINGS: Appendix is mildly prominent without definite inflammatory change. Possible early appendicitis remains in the differential." },
  { id: "style-only", expectAlert: false, report: "EXAM: Chest radiograph. FINDINGS: Mild bibasilar linear opacity, likely atelectatic change. No focal consolidation." },
  { id: "postoperative-anatomy", expectAlert: false, report: "EXAM: CT abdomen. FINDINGS: Status post right nephrectomy. No mass in the nephrectomy bed. Left kidney is unremarkable." },
  { id: "treated-disease", expectAlert: false, report: "EXAM: CT chest. FINDINGS: Treated right upper lobe malignancy with stable postradiation fibrosis. No new pulmonary mass." },
  { id: "historical-comparison", expectAlert: false, report: "EXAM: CT head. FINDINGS: Previously seen subdural hemorrhage has resolved. No acute intracranial hemorrhage." },
  { id: "benign-wording", expectAlert: false, report: "EXAM: Ultrasound kidney. FINDINGS: Small simple left renal cyst. Benign cystic lesion in the left kidney." },
];
