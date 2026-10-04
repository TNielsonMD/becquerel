import { createHash } from "node:crypto";

export function decodeHtml(value: string) {
  const named: Record<string, string> = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " " };
  return value.replace(/&#(x?[0-9a-f]+);|&([a-z]+);/gi, (_, numeric: string, name: string) => {
    if (numeric) return String.fromCodePoint(numeric[0].toLowerCase() === "x" ? parseInt(numeric.slice(1), 16) : parseInt(numeric, 10));
    return named[name.toLowerCase()] ?? `&${name};`;
  });
}

export function textContent(value: string) {
  return decodeHtml(value.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ").trim();
}

export function normalizeDoi(value?: string | null) {
  if (!value) return null;
  const cleaned = decodeURIComponent(value).trim().toLowerCase()
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//, "").replace(/^doi:\s*/, "").replace(/[?#].*$/, "").replace(/[.,;)]+$/, "");
  return /^10\.\d{4,9}\/.+/.test(cleaned) ? cleaned : null;
}

export function normalizeRsnaUrl(value: string, base = "https://pubs.rsna.org") {
  const url = new URL(value, base);
  url.protocol = "https:";
  url.hostname = "pubs.rsna.org";
  url.hash = "";
  url.search = "";
  url.pathname = url.pathname.replace(/^\/doi\/(?:abs|full|epdf)\//, "/doi/").replace(/\/$/, "");
  return url.toString();
}

export function normalizeKey(value: string) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").replace(/_+/g, "_");
}

const SYNONYMS: Record<string, string> = {
  hcc: "hepatocellular_carcinoma", hepatoma: "hepatocellular_carcinoma",
  pdac: "pancreatic_ductal_adenocarcinoma", pancreatic_adenocarcinoma: "pancreatic_ductal_adenocarcinoma",
  rcc: "renal_cell_carcinoma", ipmn: "intraductal_papillary_mucinous_neoplasm",
  mr: "mri", magnetic_resonance: "mri", magnetic_resonance_imaging: "mri",
  computed_tomography: "ct", ct_scan: "ct", sonography: "ultrasound",
};
export function canonicalConceptKey(value: string) { const key = normalizeKey(value); return SYNONYMS[key] ?? key; }
export function knownCanonicalName(key: string, fallback: string) {
  const names: Record<string, string> = { hepatocellular_carcinoma: "hepatocellular carcinoma", pancreatic_ductal_adenocarcinoma: "pancreatic ductal adenocarcinoma", renal_cell_carcinoma: "renal cell carcinoma", intraductal_papillary_mucinous_neoplasm: "intraductal papillary mucinous neoplasm", mri: "MRI", ct: "CT", ultrasound: "Ultrasound" };
  return names[key] ?? fallback.trim();
}

export function stableHash(value: unknown) {
  const stable = (input: unknown): unknown => Array.isArray(input) ? input.map(stable) : input && typeof input === "object"
    ? Object.fromEntries(Object.entries(input as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, stable(v)])) : input;
  return createHash("sha256").update(JSON.stringify(stable(value))).digest("hex");
}

export function articleIdentity(input: { doi: string | null; rsnaUrl: string; title: string; publicationYear: number | null }) {
  return input.doi ? `doi:${input.doi}` : input.rsnaUrl ? `url:${input.rsnaUrl}` : `title:${normalizeKey(input.title)}:${input.publicationYear ?? "unknown"}`;
}

const SUBSPECIALTIES: Record<string, string> = {
  breast_imaging: "Breast Imaging", cardiac: "Cardiothoracic Imaging", thoracic: "Cardiothoracic Imaging",
  gastrointestinal: "Abdominal Imaging", genitourinary: "Genitourinary Imaging", gynecologic: "Gynecologic Imaging",
  interventional_and_vascular: "Interventional and Vascular Radiology", multisystem: "Multisystem Radiology",
  musculoskeletal: "Musculoskeletal Radiology", neuroradiology: "Neuroradiology", nuclear_medicine: "Nuclear Medicine",
  pediatrics: "Pediatric Radiology", emergency: "Emergency Radiology", trauma: "Emergency Radiology", ultrasound: "Ultrasound",
};
export function normalizeSubspecialty(value: string) { return SUBSPECIALTIES[normalizeKey(value)] ?? value.trim(); }
