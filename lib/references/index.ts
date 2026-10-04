import type { LearningReference } from "@/lib/types";

const radiopaedia = (title: string, slug: string): LearningReference => ({
  source: "radiopaedia",
  title,
  url: `https://radiopaedia.org/articles/${slug}`,
});

/**
 * Reference registry. Do not let the model invent URLs/DOIs.
 * Every production reference should be manually verified before release.
 */
export const REFERENCE_REGISTRY: Record<string, LearningReference[]> = {
  rib_fractures: [radiopaedia("Rib fractures", "rib-fractures")],
  pulmonary_contusion: [radiopaedia("Pulmonary contusion", "pulmonary-contusion")],
  blunt_aortic_injury: [radiopaedia("Traumatic aortic injury", "traumatic-aortic-injury")],
  cirrhosis: [radiopaedia("Cirrhosis", "cirrhosis")],
  pancreatitis: [radiopaedia("Acute pancreatitis", "acute-pancreatitis")],
  renal_cystic_lesion: [radiopaedia("Bosniak classification of cystic renal masses", "bosniak-classification-system-of-renal-cystic-masses")],
  tips: [radiopaedia("Transjugular intrahepatic portosystemic shunt", "transjugular-intrahepatic-portosystemic-shunt")],
  pneumothorax: [radiopaedia("Pneumothorax", "pneumothorax")],
};

export function referencesFor(topicKey: string) {
  return REFERENCE_REGISTRY[topicKey] ?? [];
}
