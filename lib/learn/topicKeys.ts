const ALIASES: Record<string, string> = {
  hepatic_cirrhosis: "cirrhosis",
  cirrhotic_morphology: "cirrhosis",
  cystic_renal_lesion: "renal_cystic_lesion",
  acute_pancreatitis: "pancreatitis",
  interstitial_edematous_pancreatitis: "pancreatitis",
  renal_cyst: "renal_cystic_lesion",
  indeterminate_renal_lesion: "renal_cystic_lesion",
  complex_renal_cyst: "renal_cystic_lesion",
  coronary_calcification: "coronary_artery_calcification",
  coronary_calcium: "coronary_artery_calcification",
  cad_calcification: "coronary_artery_calcification",
  rib_fracture: "rib_fractures",
  pulmonary_contusions: "pulmonary_contusion",
  traumatic_aortic_injury: "blunt_aortic_injury",
  transjugular_intrahepatic_portosystemic_shunt: "tips",
};

export function normalizeTopicKey(input: string) {
  const slug = input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return ALIASES[slug] ?? slug;
}
