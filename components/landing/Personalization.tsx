"use client";

import { useInView } from "motion/react";
import { Reveal } from "./Reveal";
import { useState, useRef } from "react";
import { Fingerprint, History, SlidersHorizontal } from "lucide-react";
import p from "./personalization.module.css";

const styles = [
  { label: "Concise", text: "Medial meniscus posterior root-equivalent tear with 4 mm of extrusion." },
  { label: "Detailed", text: "Complete radial tear of the medial meniscus 5 mm from the posterior root attachment, with 4 mm of medial extrusion." },
];
const stages = [
  { label: "Recurring", detail: "Several earlier reports describe a meniscal root tear but omit the degree of extrusion." },
  { label: "Reinforced", detail: "On similar knee MRIs, Second Look asks more often, “How far is the medial meniscus extruded?”" },
  { label: "Graduated", detail: "You consistently document extrusion without a reminder. This check returns to its usual priority." },
];

export function Personalization() {
  const track = useRef<HTMLDivElement>(null);
  const visible = useInView(track, { once: true, amount: .5 });
  const [style, chooseStyle] = useState(0);
  const [stage, chooseStage] = useState(1);
  return <section id="personalization" className={p.section} aria-labelledby="personal-title">
    <Reveal className={p.copy}>
      <p className={p.label}><Fingerprint size={18} aria-hidden="true"/>Personalization</p>
      <h2 id="personal-title">A workspace that learns how you report.</h2>
      <p><strong>Reporting Signature</strong> learns from examples of your impressions. It adapts each draft to your preferred length, structure, and terminology.</p>
      <p><strong>Reporting Insights</strong> tracks recurring errors and omissions. Second Look brings those checks up more often on similar cases. Once you consistently catch the issue yourself, the association graduates and reminders taper off.</p>
    </Reveal>
    <Reveal className={p.preview} delay={80}>
      <div className={p.head}><SlidersHorizontal aria-hidden="true"/>Reporting Signature<span>Knee MRI preview</span></div>
      <div className={p.style} role="group" aria-label="Example impression style">
        {styles.map(({label}, i) => <button key={label} aria-pressed={i === style} onClick={() => chooseStyle(i)}>{label}</button>)}
      </div>
      <p className={p.impression} aria-live="polite"><span key={style}>{styles[style].text}</span></p>
      <div className={p.head}><History aria-hidden="true"/>Reporting Insights</div>
      <h3>Meniscal extrusion</h3>
      <div ref={track} data-visible={visible} className={p.stages} role="group" aria-label="Explore the stages of a recurring omission">
        {stages.map(({label}, i) => <button key={label} aria-pressed={i === stage} data-reached={i <= stage} onClick={() => chooseStage(i)}>{label}</button>)}
      </div>
      <p className={p.detail} aria-live="polite"><span key={stage}>{stages[stage].detail}</span></p>
    </Reveal>
  </section>;
}
