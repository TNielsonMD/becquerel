export type AssociationRule = {
  key: string;
  title: string;
  triggers: string[];
  associated: string[];
};

export const ASSOCIATION_RULES: AssociationRule[] = [
  {
    key: "rib_fractures",
    title: "Rib fractures",
    triggers: ["rib fracture", "rib fractures"],
    associated: ["pneumothorax", "hemothorax", "pulmonary contusion", "flail chest", "diaphragmatic injury", "adjacent solid-organ injury"],
  },
  {
    key: "pancreatitis",
    title: "Acute pancreatitis",
    triggers: ["pancreatitis", "peripancreatic fat stranding"],
    associated: ["necrosis", "acute peripancreatic collection", "pseudoaneurysm", "splenic vein thrombosis", "portal vein thrombosis"],
  },
  {
    key: "cirrhosis",
    title: "Cirrhosis",
    triggers: ["cirrhotic", "cirrhosis"],
    associated: ["portal hypertension", "ascites", "varices", "splenomegaly", "portal vein thrombosis", "hepatocellular carcinoma"],
  },
  {
    key: "tips",
    title: "TIPS",
    triggers: ["tips"],
    associated: ["TIPS velocities", "portal vein velocity", "portal flow direction", "ascites", "varices"],
  },
  {
    key: "decubitus_ulcer",
    title: "Decubitus ulcer",
    triggers: ["decubitus", "pressure ulcer"],
    associated: ["soft-tissue abscess", "subcutaneous gas", "osteomyelitis"],
  },
  {
    key: "renal_cystic_lesion",
    title: "Cystic renal lesion",
    triggers: ["indeterminate renal cyst", "indeterminate renal lesion", "complex renal cyst"],
    associated: ["enhancement", "septations", "wall thickening", "mural nodule", "calcification", "Bosniak features"],
  },
  {
    key: "pulmonary_contusion",
    title: "Pulmonary contusion",
    triggers: ["pulmonary contusion", "pulmonary contusions"],
    associated: ["delayed radiographic progression", "pneumothorax", "hemothorax", "rib fractures", "respiratory compromise"],
  },
  {
    key: "coronary_artery_calcification",
    title: "Coronary artery calcification",
    triggers: ["severe coronary artery calcification", "severe coronary artery calcifications", "coronary artery calcification", "coronary artery calcifications"],
    associated: ["coronary atherosclerotic plaque burden", "cardiovascular risk", "prior coronary intervention", "luminal stenosis is not directly determined by calcium burden"],
  },
  {
    key: "blunt_aortic_injury",
    title: "Blunt thoracic aortic injury",
    triggers: ["high-energy mechanism", "mediastinal hematoma", "aortic injury"],
    associated: ["mediastinal hematoma", "intimal flap", "pseudoaneurysm", "contour abnormality"],
  },
];

export function getAssociationRules(report: string) {
  const lower = report.toLowerCase();
  return ASSOCIATION_RULES.filter((rule) => rule.triggers.some((trigger) => lower.includes(trigger)));
}
