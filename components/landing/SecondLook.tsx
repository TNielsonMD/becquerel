"use client";

import { useState } from "react";
import { ArrowUpRight, Minus, Network, ThumbsDown, ThumbsUp } from "lucide-react";
import { examples } from "./cases";
import { Reveal } from "./Reveal";
import s from "./second-look.module.css";

type Rating = "Useful" | "Not useful";
type Context = {
  exam: string;
  topic: string;
  detail: string;
  question: string;
  history: (Rating | null)[];
};

// Separate, illustrative contexts. These are not measurements or patient records.
const contexts: Context[] = [
  {
    exam: "Liver MRI",
    topic: "Cirrhosis",
    detail: "A portal vein filling defect lies beside a liver mass.",
    question: examples[0].check.title,
    history: ["Useful", null, "Not useful", "Useful", "Useful"],
  },
  {
    exam: "Pancreas CT",
    topic: "Acute pancreatitis",
    detail: "A splenic vein thrombus reaches the venous confluence.",
    question: "Does the clot extend into the portal vein?",
    history: [null, "Useful", "Useful", "Not useful", null],
  },
];

function AssociationMap({ active }: { active: number }) {
  return <div className={s.map} data-active={active} role="img" aria-label="Cirrhosis and acute pancreatitis both connect to portal vein thrombosis. Select an exam below to highlight its connection.">
    <div className={s.field} />
    <svg className={s.mesh} viewBox="0 0 600 280" fill="none" preserveAspectRatio="none">
      <g id="association-cluster">
        <path d="M-30 127L43 92 16 34 81 57 145 16 176 64 208 29 254 81 300 42M43 92L81 57 176 64 254 81 240 154 193 192 143 155 63 193 27 161 43 92 143 155 81 57M63 193L33 232 -22 209M33 232L106 250 143 155 176 64 240 154 300 121M106 250L193 192 200 252 266 234M27 161L-40 201M145 16L208 29 300 -15M193 192L291 163M16 34L4 -20M208 29L176 -15"/>
        {[[43,92],[16,34],[81,57],[145,16],[176,64],[208,29],[254,81],[240,154],[193,192],[143,155],[63,193],[27,161],[33,232],[106,250],[200,252],[266,234]].map(([x,y]) =>
          <circle key={x} cx={x} cy={y} r={x % 3 + 1.3} />)}
      </g>
      <use href="#association-cluster" transform="translate(600 0) scale(-1 1)" />
    </svg>
    <svg className={s.links} viewBox="0 0 600 280" fill="none" preserveAspectRatio="none">
      <path d="M66 59L150 123 231 42 M150 123L68 187 M534 59L450 123 369 42 M450 123L532 187" />
      <path pathLength={1} className={s.left} d="M150 123C150 187 300 134 300 204" />
      <path pathLength={1} className={s.right} d="M450 123C450 187 300 134 300 204" />
      <path className={s.stem} d="M300 244V280" />
    </svg>
    <span className={s.satellite} style={{left:"11%",top:"21%"}}>Ascites</span>
    <span className={s.satellite} style={{left:"38.5%",top:"15%"}}>HCC</span>
    <span className={s.satellite} style={{left:"11.33%",top:"66.8%"}}>Varices</span>
    <span className={s.satellite} style={{left:"61.5%",top:"15%"}}>Necrosis</span>
    <span className={s.satellite} style={{left:"89%",top:"21%"}}>Fluid collection</span>
    <span className={s.satellite} style={{left:"88.67%",top:"66.8%"}}><span>Pseudoaneurysm</span></span>
    {contexts.map((c,i) => <strong key={c.exam} className={s.hub} data-selected={active === i}
      style={{left:i === 0 ? "25%" : "75%"}}>{c.topic}</strong>)}
    <strong className={s.shared}>Portal vein thrombosis</strong>
  </div>;
}

function RatingHistory({ history, rating }: { history: Context["history"]; rating: Rating | null }) {
  return <div className={s.history}>
    <div><span>Example rating history</span><span>This case</span></div>
    <ol>
      {[...history, rating].map((value,i) => {
        const Icon = value === "Useful" ? ThumbsUp : value ? ThumbsDown : Minus;
        return <li key={i} data-value={value} title={value ?? "Unrated"}>
          <Icon aria-hidden="true"/><span className={s.sr}>{value ?? "Unrated"}</span>
        </li>;
      })}
    </ol>
  </div>;
}

function FeedbackExample() {
  const [active, setActive] = useState(0);
  const [ratings, setRatings] = useState<(Rating | null)[]>(() => contexts.map(() => null));
  const context = contexts[active];
  const rating = ratings[active];
  function rate(value: Rating) {
    setRatings(previous => previous.map((old, i) => i === active ? (old === value ? null : value) : old));
  }

  return <Reveal className={s.example} delay={60}>
    <AssociationMap active={active}/>
    <div className={s.panel}>
      <div className={s.switch} role="group" aria-label="Choose a portal vein example">
        {contexts.map((c,i) => <button key={c.exam} aria-pressed={active === i} onClick={() => setActive(i)}>{c.exam}</button>)}
        <span>Simulated feedback</span>
      </div>
      <div className={s.prompt} aria-live="polite" aria-atomic="true">
        <span className={s.sr}>{context.topic} and portal vein thrombosis. </span>
        <p>{context.detail}</p>
        <h3>{context.question}</h3>
      </div>
      <div className={s.vote} role="group" aria-label="Was this question useful?">
        <button aria-pressed={rating === "Useful"} onClick={() => rate("Useful")}><ThumbsUp/>Useful</button>
        <button aria-pressed={rating === "Not useful"} onClick={() => rate("Not useful")}><ThumbsDown/>Not useful</button>
      </div>
      <RatingHistory history={context.history} rating={rating}/>
    </div>
  </Reveal>;
}

export function SecondLook({ onSelect }: { onSelect: (index: number) => void }) {
  return <section id="second-look" className={s.section} aria-labelledby="check-title">
    <div className={s.wrap}>
      <Reveal className={s.copy}>
        <p className={s.label}><Network aria-hidden="true" size={18}/> Inside Second Look</p>
        <h2 id="check-title">What makes a question worth asking?</h2>
        <ol className={s.steps}>
          <li>
            <h3>AI connects related findings</h3>
            <p>Becquerel groups related terms by meaning. Its AI links both cirrhosis and acute pancreatitis to portal vein thrombosis, then asks a different question for each case.</p>
          </li>
          <li>
            <h3>Radiologists judge its usefulness</h3>
            <p>Did the prompt give you a reason to revisit the images? A check can be useful even when you rule out the finding.</p>
          </li>
          <li>
            <h3>We track feedback over time</h3>
            <p>Becquerel tracks how often each prompt appears and how radiologists rate it in similar cases. Reviewers can refine when to show it or retire it.</p>
          </li>
        </ol>
      </Reveal>
      <FeedbackExample/>
      <Reveal className={s.cases}>
        {examples.map((entry,i) => <a key={entry.exam} href="#sample" onClick={() => onSelect(i)}>
          <span>{entry.exam} <ArrowUpRight size={15} aria-hidden="true"/></span>
          <strong>{entry.indication}</strong>
        </a>)}
      </Reveal>
    </div>
  </section>;
}
