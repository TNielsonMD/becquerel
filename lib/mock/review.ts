import type { ReviewModelOutput } from "@/lib/ai/schemas/review";

export function buildMockReview(report: string): ReviewModelOutput {
  const lower = report.toLowerCase();
  const secondLook: ReviewModelOutput["secondLook"] = [];
  const edits: ReviewModelOutput["edits"] = [];
  const impression: string[] = [];
  const learnTopics: ReviewModelOutput["learnTopics"] = [];

  if (/hypotension/.test(lower) && /negative for pulmonary embol|no pulmonary embol|negative for pulmonary embolus/.test(lower)) {
    secondLook.push({
      feedbackKey: "hypotension__alternative_acute_cause",
      findingKey: "hypotension",
      associationKey: "alternative_acute_cause",
      title: "Hypotension with negative PE — look for an alternative acute cause",
      reason: "Recheck for pericardial effusion, acute aortic abnormality, occult hemorrhage, and CT signs of systemic hypoperfusion.",
      priority: "high",
      confidence: "needs_image_confirmation",
    });
  }
  if (/cirrhot/.test(lower)) {
    secondLook.push({
      feedbackKey: "cirrhosis__portal_vein_thrombosis",
      findingKey: "cirrhosis",
      associationKey: "portal_vein_thrombosis",
      title: "Cirrhosis — recheck specifically for portal hypertension",
      reason: "Confirm portal vein patency, varices/collaterals, splenomegaly, ascites, and other complications.",
      priority: "high",
      confidence: "needs_image_confirmation",
    });
    learnTopics.push({ topicKey: "cirrhosis", title: "Cirrhosis" });
  }
  if (/rib fracture/.test(lower)) {
    secondLook.push({
      feedbackKey: "rib_fractures__associated_thoracic_injury",
      findingKey: "rib_fractures",
      associationKey: "associated_thoracic_injury",
      title: "Rib fractures — reassess associated thoracic injuries",
      reason: "Recheck for pneumothorax, hemothorax, pulmonary contusion, flail segment, and lower-rib adjacent organ injury.",
      priority: "high",
      confidence: "needs_image_confirmation",
    });
    learnTopics.push({ topicKey: "rib_fractures", title: "Rib fractures" });
  }
  if (/indeterminate renal cyst|indeterminate renal lesion/.test(lower)) {
    secondLook.push({
      feedbackKey: "indeterminate_renal_lesion__complex_cystic_features",
      findingKey: "indeterminate_renal_lesion",
      associationKey: "complex_cystic_features",
      title: "Indeterminate renal lesion — verify true cystic/simple features",
      reason: "Check attenuation/enhancement, septations, wall thickening, calcification, or nodularity before calling a cyst.",
      priority: "medium",
      confidence: "needs_image_confirmation",
    });
    learnTopics.push({ topicKey: "renal_cystic_lesion", title: "Cystic renal lesion" });
  }
  if (/thick walled|thick-walled/.test(lower) && /bladder/.test(lower)) {
    secondLook.push({
      feedbackKey: "bladder_wall_thickening__underdistention",
      findingKey: "bladder_wall_thickening",
      associationKey: "underdistention",
      title: "Thick-walled bladder — confirm distention",
      reason: "Underdistention can simulate wall thickening; check for adequate distention and perivesical inflammatory change.",
      priority: "medium",
      confidence: "needs_image_confirmation",
    });
  }

  if (/liquid stool/.test(lower)) {
    edits.push({
      section: "STOMACH / SMALL BOWEL",
      category: "terminology_error",
      severity: "medium",
      confidence: "definite",
      originalText: "Small bowel is normal in caliber with liquid stool throughout the majority.",
      replacementText: "Small bowel is normal in caliber with fluid throughout much of the small bowel.",
      why: "'Liquid stool' is inappropriate terminology for small-bowel contents and likely represents a dictation error.",
    });
  }

  if (/technically indeterminate renal cyst/.test(lower)) {
    edits.push({
      section: "KIDNEYS",
      category: "contradiction",
      severity: "medium",
      confidence: "needs_image_confirmation",
      originalText: "Scattered technically indeterminate renal cysts.",
      replacementText: "Scattered renal hypodense lesions, some of which are technically indeterminate.",
      why: "Calling a lesion both a cyst and technically indeterminate is internally inconsistent unless its cystic nature is established.",
    });
  }

  if (/scan delay:\s*bt sec/i.test(report)) {
    edits.push({
      section: "TECHNIQUE",
      category: "report_integrity",
      severity: "low",
      confidence: "definite",
      originalText: "Scan delay: bt sec.",
      replacementText: "",
      why: "Unresolved template field; remove or replace with the correct acquisition timing if needed.",
    });
  }

  if ((lower.match(/patient weight:/g) ?? []).length > 1) {
    edits.push({
      section: "TECHNIQUE",
      category: "report_integrity",
      severity: "low",
      confidence: "definite",
      originalText: "Duplicated acquisition parameters in technique.",
      replacementText: "Remove the duplicated acquisition-parameter block.",
      why: "Duplicate technique metadata is a report-integrity error and adds noise without clinical value.",
    });
  }

  if (/thick walled/.test(lower) && /urinary bladder/.test(lower)) {
    edits.push({
      section: "URINARY BLADDER",
      category: "significant_clarity",
      severity: "medium",
      confidence: "needs_image_confirmation",
      originalText: "Thick walled.",
      replacementText: "Diffuse urinary bladder wall thickening.",
      why: "Confirm the bladder is adequately distended; underdistention can mimic true wall thickening.",
    });
  }

  if (/negative for pulmonary embol/.test(lower)) impression.push("No pulmonary embolism. No acute abnormality identified in the chest, abdomen, or pelvis to account for hypotension.");
  if (/cirrhot/.test(lower)) impression.push("Cirrhosis.");
  if (/cholelithiasis/.test(lower)) impression.push("Cholelithiasis without CT evidence of acute cholecystitis.");
  if (/severe coronary artery calc/.test(lower)) {
    impression.push("Severe coronary artery calcifications.");
    learnTopics.push({ topicKey: "coronary_artery_calcification", title: "Coronary artery calcification" });
  }
  if (/rib fracture/.test(lower)) impression.push("Acute rib fractures with associated thoracic findings as described above.");

  if (!impression.length) impression.push("No acute abnormality identified on the provided report.");

  return {
    secondLook: secondLook.slice(0, 4),
    edits,
    impression: impression.slice(0, 6),
    learnTopics: dedupeTopics(learnTopics).slice(0, 4),
  };
}

function dedupeTopics(topics: ReviewModelOutput["learnTopics"]) {
  const seen = new Set<string>();
  return topics.filter((topic) => {
    if (seen.has(topic.topicKey)) return false;
    seen.add(topic.topicKey);
    return true;
  });
}
