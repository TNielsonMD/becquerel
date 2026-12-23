import type { Example } from "./case-model";

const portalVein = "The right anterior portal vein is expanded by a filling defect adjacent to the segment VIII mass.";
const mass = "A 3.6 cm segment VIII mass shows nonrim arterial phase hyperenhancement, nonperipheral washout and an enhancing capsule.";

const liver: Example = {
  exam: "Liver MRI",
  indication: "Hepatocellular carcinoma",
  report: `EXAM: MRI abdomen without and with IV contrast

INDICATION: Hepatitis C cirrhosis. New observation on surveillance ultrasound. No prior liver-directed therapy.

TECHNIQUE: T1, T2 and diffusion-weighted imaging. Dynamic imaging with extracellular contrast, including late arterial, portal venous and delayed phases. Subtraction images available.

FINDINGS:

Vasculature: ${portalVein} The right portal vein trunk and main portal vein are patent. Hepatic veins are patent.

Liver: Cirrhotic morphology. ${mass} No other suspicious hepatic observation.

Biliary tree: No ductal dilatation.

Spleen: Mild splenomegaly.

Peritoneum and lymph nodes: No ascites or enlarged abdominal lymph nodes.`,
  links: [
    { label: "Portal vein", source: portalVein, phrase: "indeterminate",
      impression: "Right anterior portal vein thrombosis, indeterminate for tumor involvement. Main portal vein patent." },
    { label: "Liver", source: mass, phrase: "LR-5",
      impression: "3.6 cm segment VIII hepatocellular carcinoma (LR-5) in a cirrhotic liver." },
  ],
  check: {
    title: "Bland thrombus or tumor in vein?",
    description: "The portal vein defect abuts the HCC. Look for enhancing soft tissue on arterial subtraction and portal venous images.",
    action: "Review portal vein",
    why: "Vascular invasion changes staging. Check for motion on source images and trace the branch to the main portal vein.",
    outcomes: [
      { label: "Enhancement", phrase: "LR-TIV",
        source: "Unequivocally enhancing soft tissue extends from the mass into the right anterior portal vein.",
        impression: "Tumor in vein (LR-TIV) contiguous with the segment VIII HCC, confined to the right anterior portal vein.",
        summary: "Enhancing tissue connects the HCC to the right anterior portal vein. The impression now describes macrovascular invasion and its extent.",
        answer: "Yes. The decisive finding is unequivocally enhancing soft tissue inside the vein. Continuity with the LR-5 mass identifies HCC as the source. The main portal vein remains patent." },
      { label: "No enhancement", phrase: "bland thrombus",
        source: "The right anterior portal vein thrombus does not enhance on well-registered subtraction images.",
        impression: "Right anterior portal vein thrombosis without enhancement, favoring bland thrombus. Main portal vein patent.",
        summary: "The lack of enhancement favors bland thrombus. The impression retains the branch involved and the patency of the main portal vein.",
        answer: "No. The thrombus does not enhance on technically adequate images. That favors bland thrombus even though the branch is expanded and touches the HCC." },
      { label: "Equivocal", phrase: "indeterminate",
        source: "Motion limits assessment of enhancement in the right anterior portal vein thrombus.",
        impression: "Right anterior portal vein thrombosis, indeterminate for tumor involvement due to motion. Main portal vein patent.",
        summary: "Motion limits the assessment of enhancement. The impression describes the thrombosis and leaves tumor involvement indeterminate.",
        answer: "The evidence is insufficient. Motion can mimic enhancement on subtraction, and the source images are equivocal. Keep the extent of thrombosis in the impression and leave tumor involvement indeterminate." },
    ],
  },
  prompts: ["Does the thrombus meet LR-TIV criteria?", "Could this be an arterioportal shunt?", "Find papers on LI-RADS and hepatic vessels."],
  answers: [
    "The draft leaves that open. Expansion and proximity to the HCC raise suspicion. LR-TIV requires unequivocally enhancing soft tissue in the vein. The report describes a filling defect but says nothing about its enhancement.",
    "Early contrast in a portal branch can reflect shunting. Compare the arterial phase with precontrast and portal venous images. Look for a discrete enhancing soft tissue component that persists as a filling defect as the surrounding vein opacifies.",
  ],
  topic: "HCC and portal vein invasion",
  pearl: "Assess the mass and the vein separately. The liver observation can meet LR-5 criteria while the nature of the adjacent thrombus remains uncertain.",
  associations: ["Portal branch expansion and continuity with the mass", "Early portal venous opacification from arterioportal shunting", "Bland thrombosis in the setting of portal hypertension"],
  articles: [
    { title: "How to Use LI-RADS to Report Liver CT and MRI Observations", year: 2021, doi: "10.1148/rg.2021200205" },
    { title: "A Comprehensive Approach to Hepatic Vascular Disease", year: 2017, doi: "10.1148/rg.2017160161" },
  ],
};

const artery = "An 8 mm round arterial-phase focus lies along the splenic artery at the edge of the collection.";
const collection = "The pancreatic body does not enhance. A 7.2 cm collection containing fluid and debris extends into the lesser sac without a defined wall.";

const pancreas: Example = {
  exam: "Pancreas CT",
  indication: "Necrotizing pancreatitis",
  report: `EXAM: CT abdomen with IV contrast

INDICATION: Acute pancreatitis, day 9 from symptom onset. New drop in hemoglobin.

TECHNIQUE: Arterial and portal venous phase CT with thin multiplanar reformats.

FINDINGS:

Vessels: ${artery} The splenic, superior mesenteric and portal veins are patent.

Pancreas: ${collection} No gas in the collection. The head and tail enhance.

Biliary tree: No biliary ductal dilatation.

Peritoneum: Trace free fluid. No free air.`,
  links: [
    { label: "Splenic artery", source: artery, phrase: "pseudoaneurysm",
      impression: "Indeterminate 8 mm arterial focus along the collection, suspicious for a splenic artery pseudoaneurysm." },
    { label: "Pancreas", source: collection, phrase: "acute necrotic collection",
      impression: "Acute necrotizing pancreatitis with a 7.2 cm acute necrotic collection in the lesser sac." },
  ],
  check: {
    title: "Pseudoaneurysm or a vessel seen end-on?",
    description: "With falling hemoglobin, trace the splenic artery on thin arterial reformats. Does the 8 mm focus have a neck or continue as a looping vessel?",
    action: "Review splenic artery",
    why: "A pseudoaneurysm can bleed into a necrotic collection. Compare phases for a contained sac that follows arterial enhancement or contrast spreading beyond its margins.",
    outcomes: [
      { label: "Pseudoaneurysm", phrase: "pseudoaneurysm", first: true,
        source: "An 8 mm saccular outpouching arising from the splenic artery via a narrow neck follows the arterial blood pool. No active extravasation.",
        impression: "8 mm splenic artery pseudoaneurysm at the collection margin. No active contrast extravasation.",
        summary: "The neck connects the sac to the splenic artery. The pseudoaneurysm now leads the impression, even without active extravasation.",
        answer: "Yes. The reformats show a sac communicating with the splenic artery through a neck. Its enhancement follows the arterial blood pool. The vascular complication now leads the impression even without visible extravasation." },
      { label: "Tortuous vessel", phrase: "tortuous splenic artery",
        source: "The round focus is continuous with a loop of the tortuous splenic artery on orthogonal reformats. No focal outpouching or extravasation.",
        impression: "Arterial focus corresponds to a tortuous splenic artery. No pseudoaneurysm or active extravasation.",
        summary: "The vessel loop accounts for the round focus. The updated impression removes the suspected pseudoaneurysm.",
        answer: "No. On orthogonal reformats the apparent sac continues into a loop of the splenic artery. The image review accounts for the round focus but leaves the drop in hemoglobin unexplained." },
    ],
  },
  prompts: ["Is this a splenic artery pseudoaneurysm?", "Why isn’t this a pseudocyst?", "Find papers on pancreatic necrosis."],
  answers: [
    "It’s suspicious. A round focus by itself could be a vessel seen in cross section. Trace the artery across consecutive thin sections to distinguish a contained sac from a loop. Check for contrast spreading into the collection on the later phase.",
    "The pancreatic body is necrotic, and the collection contains debris without a mature wall on day nine. That supports an acute necrotic collection. A pseudocyst is an encapsulated fluid collection without solid necrotic material.",
  ],
  topic: "Necrotizing pancreatitis",
  pearl: "The wall and contents determine how to name the collection. An acute necrotic collection can evolve into walled-off necrosis as it develops an organized capsule.",
  associations: ["Splenic artery pseudoaneurysm and hemorrhage", "Splenic vein thrombosis with gastric collaterals", "Pancreatic duct disruption across a necrotic segment"],
  articles: [
    { title: "Acute Pancreatitis: Clinical and Morphologic Classification", year: 2025, doi: "10.1148/rg.240130" },
    { title: "Necrotizing Pancreatitis: Diagnosis, Imaging, and Intervention", year: 2014, doi: "10.1148/rg.345130012" },
  ],
};

const condyle = "Focal marrow edema-like signal involves the weight-bearing medial femoral condyle. The articular contour is preserved.";
const root = "Complete radial tear of the medial meniscus 5 mm from its posterior root attachment with 4 mm of medial extrusion.";

const knee: Example = {
  exam: "Knee MRI",
  indication: "Meniscal root tear",
  report: `EXAM: MRI right knee without IV contrast

INDICATION: Sudden medial knee pain with weight bearing. No trauma.

TECHNIQUE: Coronal T1 and multiplanar proton density and fluid-sensitive sequences.

FINDINGS:

Bones: ${condyle}

Menisci: ${root} Intact lateral meniscus.

Cartilage: Mild medial compartment chondral thinning. No full-thickness defect.

Ligaments: Cruciate and collateral ligaments are intact.

Extensor mechanism: Intact.

Joint: Small effusion. No displaced intra-articular body.`,
  links: [
    { label: "Medial femoral condyle", source: condyle, phrase: "marrow edema",
      impression: "Focal medial femoral condyle marrow edema without articular surface collapse." },
    { label: "Medial meniscus", source: root, phrase: "root-equivalent tear",
      impression: "Posterior root-equivalent tear of the medial meniscus with 4 mm of extrusion." },
  ],
  check: {
    title: "Is there a subchondral insufficiency fracture?",
    description: "The root tear and extrusion increase medial compartment load. On coronal T1 and sagittal fluid-sensitive images, look for a low-signal line parallel to the subchondral plate.",
    action: "Review medial condyle",
    why: "Marrow edema can obscure a subtle fracture. Follow the subchondral plate in both planes and assess for flattening, a fluid cleft or collapse.",
    outcomes: [
      { label: "Fracture line", first: true, phrase: "insufficiency fracture",
        source: "A subchondral low-signal line parallels the articular surface of the weight-bearing medial femoral condyle with surrounding edema. No collapse.",
        impression: "Subchondral insufficiency fracture of the medial femoral condyle without collapse.",
        summary: "The subchondral line within the edema supports an insufficiency fracture. The fracture now leads the impression, with the preserved contour documented.",
        answer: "Yes. A low-signal line just beneath and parallel to the articular surface, surrounded by edema, supports an insufficiency fracture in this atraumatic setting. The preserved contour is worth stating explicitly." },
      { label: "Focal edema without fracture", phrase: "marrow edema",
        source: "Focal marrow edema-like signal in the medial femoral condyle without a discrete subchondral fracture line, flattening or collapse.",
        impression: "Focal medial femoral condyle marrow edema without a visible fracture line or collapse.",
        summary: "Edema alone is nonspecific. The draft reports the absence of a visible fracture line and keeps the meniscal root tear first.",
        answer: "The edema is nonspecific. A fracture line can be subtle early on. The revised draft describes the edema and preserved contour without assigning a definite fracture diagnosis." },
    ],
  },
  prompts: ["Does the edema support an insufficiency fracture?", "Why call this a root-equivalent tear?", "Find papers on meniscal root tears."],
  answers: [
    "It raises suspicion in this setting. The medial meniscus is extruded and the patient has sudden pain without trauma. Look for a subchondral low-signal line through the edema before calling a definite fracture.",
    "This complete radial tear is only 5 mm from the posterior root attachment. It interrupts circumferential fibers close to the root, compromising hoop stress transmission. The 4 mm of extrusion is a supporting clue.",
  ],
  topic: "Meniscal root tears",
  pearl: "With an extruded medial meniscus, follow the posterior root to its attachment. Then inspect the weight-bearing femoral condyle and tibial plateau for subchondral injury.",
  associations: ["Medial meniscal extrusion and loss of hoop tension", "Subchondral insufficiency fracture in the loaded compartment", "Accelerated medial compartment cartilage loss"],
  articles: [
    { title: "Knee MRI: Meniscus Roots, Ramps, Repairs, and Repercussions", year: 2023, doi: "10.1148/rg.220208" },
    { title: "MR Imaging–based Diagnosis and Classification of Meniscal Tears", year: 2014, doi: "10.1148/rg.344125202" },
  ],
};

export const examples = [liver, pancreas, knee];
