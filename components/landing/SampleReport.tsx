"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowDown, ArrowRight, ArrowUpRight, BookOpen, Check, CheckCheck, ChevronDown, ClipboardList,
  FileText, Maximize2, MessageCircle, RotateCcw, ScanLine, ScanSearch, Undo2, X,
} from "lucide-react";
import { examples } from "./cases";
import { caseLinks, impressionOrder, reportText, type Example, type Outcome } from "./case-model";
import { LineWaves } from "./LineWaves";
import { CaseLearning } from "./CaseLearning";
import d from "./review.module.css";
import s from "./landing.module.css";
import { AccessButton } from "./Controls";

type DialogView = "draft" | "report" | "resolve" | "applied" | 0 | 1;
type DemoProps = {
  item: Example;
  outcome: Outcome | null;
  onOutcome: (value: Outcome | null) => void;
  walkthrough: number;
  onReset: () => void;
  onSelect: (index: number) => void;
};

function Review({ item, outcome, onOutcome, walkthrough, onReset, onSelect }: DemoProps) {
  const [full, setFull] = useState(true);
  const [pending, setPending] = useState<Outcome | null>(null);
  const [applied, setApplied] = useState(false);
  const [view, setView] = useState<DialogView | null>(null);
  const [original, setOriginal] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const lastWalkthrough = useRef(walkthrough);
  const modal = useRef<HTMLDialogElement>(null);
  const highlight = useRef<HTMLElement>(null);
  const { check } = item;
  const links = caseLinks(item, outcome);
  const order = impressionOrder(outcome);

  useEffect(() => {
    if (walkthrough === lastWalkthrough.current) return;
    lastWalkthrough.current = walkthrough;
    setFull(true);
    setApplied(false);
    setOriginal(false);
    setView("draft");
  }, [walkthrough]);

  useEffect(() => {
    if (view === null) return;
    const dialog = modal.current!;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    if (view !== "draft") highlight.current?.scrollIntoView({ block: "nearest" });
  }, [view, original]);

  function open(next: DialogView) {
    setOriginal(false);
    if (next === "resolve") setPending(outcome);
    setView(next);
  }
  function mode(next: boolean) {
    if (next === full) return;
    setFull(next);
    onOutcome(null);
    setApplied(false);
  }
  function revise(value: Outcome | null) {
    onOutcome(value);
    setApplied(false);
    modal.current?.close();
  }
  function pair(i: 0 | 1, finding: boolean) {
    const { label, source, phrase, impression } = links[i];
    const [start, end] = impression.split(phrase);
    return <button
      className={finding ? d.source : d.result}
      key={i} data-pair={i} data-active={active === i} aria-haspopup="dialog"
      title="Locate this finding in the report"
      onFocus={() => setActive(i)} onBlur={() => setActive(null)}
      onPointerEnter={() => setActive(i)} onPointerLeave={() => setActive(null)}
      onClick={() => open(i)}>
      {finding
        ? <><strong>{label}</strong><span>{source}</span></>
        : <><span className={d.number}>{order.indexOf(i) + 1}</span><span>{start}<mark>{phrase}</mark>{end}</span></>}
    </button>;
  }

  function runDemo() {
    modal.current?.close();
    const review = document.getElementById("sample");
    review?.focus({ preventScroll:true });
    review?.scrollIntoView({ block:"start", behavior:"instant" });
  }
  const text = reportText(item, original ? null : outcome, !original && applied);
  const selection = typeof view === "number" ? links[view].source
    : view === "applied" ? text.slice(text.indexOf("IMPRESSION:"))
    : original ? item.links[0].source : links[0].source;
  const offset = text.indexOf(selection);
  const before = text.slice(0, offset);
  const after = text.slice(offset + selection.length);
  return <div className={d.frame}>
    <div className={d.bar}>
      <div className={d.caseName}>
        <ScanLine size={18} aria-hidden="true"/>
        <div className={d.select}>
          <select aria-label="Choose a sample report" value={examples.indexOf(item)} onChange={e => onSelect(Number(e.target.value))}>
            {examples.map((entry,i) => <option value={i} key={entry.exam}>{entry.exam}</option>)}
          </select><ChevronDown size={14} />
        </div>
        <span>Case {examples.indexOf(item) + 1} of {examples.length}</span>
      </div>
      <div className={d.modes} role="group" aria-label="Review mode">
        <button aria-pressed={full} onClick={() => mode(true)}>Full Review</button>
        <button aria-pressed={!full} onClick={() => mode(false)}>Impression Only</button>
      </div>
      <button onClick={onReset} aria-label="Restart review" className={d.reset} title="Restart review"><RotateCcw size={16}/></button>
    </div>

    <div className={d.check} data-done={!!outcome} aria-live="polite">
      {full ? <>
        <h3>{outcome ? <CheckCheck/> : <ScanSearch/>}Second Look</h3>
        <div>
          <strong>{outcome ? outcome.label + " · Draft updated" : check.title}</strong>
          <p>{outcome ? outcome.summary : check.description}</p>
        </div>
        <aside>
          <button className={d.secondary} aria-haspopup="dialog" onClick={() => open("resolve")}>
            {outcome ? "Change finding" : check.action}<ArrowRight/>
          </button>
          {outcome && <button className={d.expand} onClick={() => revise(null)}><Undo2 size={14}/> Undo edit</button>}
        </aside>
      </> : <>
        <h3><ClipboardList/>Impression Only</h3>
        <p>Draft an impression from the original report. Switch to Full Review to explore the associated findings.</p>
        <button className={d.secondary} onClick={() => mode(true)}>Full Review <ArrowRight/></button>
      </>}
    </div>

    <div className={d.grid} data-focus={active}>
      <header className={d.leftTitle}>
        <h3><FileText/>Findings</h3>
        <button onClick={() => open("report")} className={d.expand}>Full report <Maximize2 size={13}/></button>
      </header>
      <div className={d.sources}>{pair(0,true)}{pair(1,true)}</div>
      <div className={d.paths} data-straight={outcome?.first} aria-hidden="true">
        <svg viewBox="0 0 100 200" preserveAspectRatio="none" fill="none">
          <path className={d.a} d={outcome?.first ? "M0 50 H100" : "M0 50 C50 50 50 150 100 150"}/>
          <path className={d.b} d={outcome?.first ? "M0 150 H100" : "M0 150 C50 150 50 50 100 50"}/>
        </svg>
        <i/><i/><i/><i/>
      </div>
      <header className={d.rightTitle}>
        <h3><ClipboardList/>Impression</h3>
        <button className={applied ? d.secondary : d.apply} onClick={() => {
          if (applied) setApplied(false);
          else { setApplied(true); open("applied"); }
        }}>
          {applied ? <><Undo2/>Undo impression</> : <><Check/>Apply impression</>}
        </button>
      </header>
      <div className={d.results}>{order.map(i => pair(i,false))}</div>
    </div>

    <dialog ref={modal} className={d.dialog} aria-labelledby="case-dialog-title"
      onClose={e => { if (!e.currentTarget.open) { setView(null); setActive(null); } }}
      onClick={e => { if (e.target === e.currentTarget) modal.current?.close(); }}>
      {view !== null && <div>
        <header>
          <div><span>{item.exam} · Sample case</span>
            <h3 id="case-dialog-title">{view === "draft" ? "Working report" : view === "resolve" ? check.title : original ? "Original report" : view === "applied" ? "Impression applied" : "Working report"}</h3>
          </div>
          <button aria-label="Close report" onClick={() => modal.current?.close()}><X size={20}/></button>
        </header>
        {view === "resolve" ? <>
          <div className={d.reconcile}>
            <p>{check.description}</p>
            <p>{check.why}</p>
            <fieldset className={d.choices}>
              <legend>Choose a simulated imaging finding</legend>
              {check.outcomes.map(choice => <label key={choice.label}>
                <input type="radio" name="finding" checked={pending === choice} onChange={() => setPending(choice)}/>
                <span><strong>{choice.label}</strong>{choice.source}</span>
              </label>)}
            </fieldset>
            {applied && <p>Changing the finding removes the applied impression so you can review the new draft.</p>}
          </div>
          <footer>
            <button className={d.secondary} onClick={() => modal.current?.close()}>Cancel</button>
            <button className={d.apply} disabled={!pending || pending === outcome} onClick={() => revise(pending)}>
              Update draft <ArrowRight/>
            </button>
          </footer>
        </> : <>
          <div className={d.document}>
            {view === "draft" ? item.report : <>{before}<mark ref={highlight}>{selection}</mark>{after}</>}
          </div>
          <footer>
            {(outcome || applied) && <button className={d.secondary} onClick={() => {
              setView("report"); setOriginal(!original);
            }}>{original ? "View updated report" : "Compare original"}</button>}
            {view === "draft" ? <>
              <span>Full Review · Prepared example</span>
              <button className={d.apply} onClick={runDemo}>Review report <ArrowRight/></button>
            </> : <button className={d.apply} onClick={() => modal.current?.close()}>Done <Check/></button>}
          </footer>
        </>}
      </div>}
    </dialog>
  </div>;
}

export function SampleReport() {
  const [walkthrough, start] = useState(0);
  const [index, choose] = useState(0);
  const [revision, restart] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const item = examples[index];
  function selectCase(i: number) {
    setOutcome(null);
    choose(i);
    if (i === index) restart(n => n + 1);
  }
  return <>
    <section className={s.hero} aria-labelledby="intro">
      <h1 id="intro">The AI workspace for radiologists</h1>
      <p>Becquerel drafts your impression and flags associated findings worth a second look. Ask Becqi about the case and save relevant papers as you read.</p>
      <div className={s.actions}>
        <AccessButton />
        <button className={s.secondary} onClick={() => { setOutcome(null); start(n => n+1); }}>Try the demo <ArrowRight size={16}/></button>
      </div>
    </section>
    <section id="sample" tabIndex={-1} className={d.sample} aria-label="Interactive demo">
      <LineWaves />
      <h2 className={d.sr}>Interactive demo</h2>
      <Review item={item} walkthrough={walkthrough} key={index + "/" + revision}
        outcome={outcome} onOutcome={setOutcome}
        onSelect={selectCase} onReset={() => selectCase(index)} />
      <div className={d.below}>
        <span>Interactive demo · Fictional cases with prepared responses</span>
        <a href="#becqi"><MessageCircle/> Ask Becqi <ArrowDown/></a>
        <a href="#learn"><BookOpen/> Learn <ArrowDown/></a>
      </div>
    </section>
    <CaseLearning item={item} answer={outcome?.answer} />
    <section id="second-look" className={s.revisit} aria-labelledby="check-title">
      <div className={s.wrap}>
        <div className={s.context}>
          <div>
            <span><ScanSearch size={18} aria-hidden="true"/> Second Look</span>
            <h2 id="check-title">What else should I check?</h2>
          </div>
          <p>Choose a case to see what Becquerel flags in the report, where to look on the images and how your interpretation changes the impression.</p>
        </div>
        <ul>
          {examples.map((entry, i) => <li key={entry.exam}>
            <a href="#sample" onClick={() => selectCase(i)}>
              <strong>{entry.indication}</strong>
              <span>{entry.check.title}</span>
              <span className={s.jump}>{entry.exam} <ArrowUpRight size={17} aria-hidden="true"/></span>
            </a>
          </li>)}
        </ul>
      </div>
    </section>
  </>;
}
