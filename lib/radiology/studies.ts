export type StudyTag = "cta_pe" | "ct_abdomen_pelvis" | "trauma_cap" | "tips_us" | "gi_bleed" | "generic";

export const STUDY_CHECKLISTS: Record<StudyTag, string[]> = {
  cta_pe: [
    "pulmonary embolus",
    "most proximal embolus level if present",
    "right heart strain",
    "pulmonary infarction",
    "central pulmonary artery caliber when relevant",
    "alternative acute cause of symptoms",
  ],
  ct_abdomen_pelvis: [
    "free air/free fluid",
    "bowel obstruction or inflammatory process",
    "solid-organ acute abnormality",
    "vascular acute abnormality when clinically relevant",
  ],
  trauma_cap: [
    "pneumothorax/hemothorax",
    "pulmonary contusion/laceration",
    "mediastinal hematoma and great-vessel injury",
    "rib/sternal/shoulder-girdle injuries",
    "thoracic and lumbar spine",
    "solid-organ injury",
    "bowel/mesenteric injury",
    "retroperitoneal hemorrhage",
    "pelvic injury",
  ],
  tips_us: [
    "proximal/mid/distal TIPS velocities",
    "main portal vein velocity",
    "portal venous flow direction",
    "hepatic vein flow",
    "ascites",
  ],
  gi_bleed: [
    "active contrast extravasation",
    "bleeding site and vascular territory",
    "bowel inflammation/mass",
    "portal hypertensive source",
  ],
  generic: [],
};

export function detectStudyTags(report: string): StudyTag[] {
  const lower = report.toLowerCase();
  const tags: StudyTag[] = [];

  if ((/ct angio chest|cta chest/.test(lower) && /pe|pte|pulmonary embol/.test(lower))) tags.push("cta_pe");
  if (/ct abdomen|abdomen and pelvis|abdomen pelvis/.test(lower)) tags.push("ct_abdomen_pelvis");
  if (/trauma|mvc|motor vehicle|fall|blunt/.test(lower) && /chest/.test(lower) && /abdomen/.test(lower)) tags.push("trauma_cap");
  if (/tips/.test(lower) && /ultrasound|doppler|velocity/.test(lower)) tags.push("tips_us");
  if (/gi bleed|gastrointestinal bleed|hematochezia|melena/.test(lower) && /cta|angio/.test(lower)) tags.push("gi_bleed");

  return tags.length ? [...new Set(tags)] : ["generic"];
}
