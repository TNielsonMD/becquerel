"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import {
  ArrowDown, ArrowRight, BookOpen, Check, CheckCheck, ChevronDown, ClipboardList,
  FileText, Maximize2, MessageCircle, RotateCcw, ScanLine, ScanSearch, Undo2, X,
} from "lucide-react";
import { examples } from "./cases";
import { caseLinks, impressionOrder, reportText, type Example, type Outcome } from "./case-model";
import { LineWaves } from "./LineWaves";
import { CaseLearning } from "./CaseLearning";
import { SecondLook } from "./SecondLook";
import d from "./review.module.css";
import s from "./landing.module.css";

type DialogView = "draft" | "report" | "resolve" | "applied" | 0 | 1;
type DemoProps = {
  item: Example;
  outcome: Outcome | null;
  onOutcome: (value: Outcome | null) => void;
  onReset: () => void;
  onSelect: (index: number) => void;
  pickerRef: RefObject<HTMLButtonElement | null>;
};

function CasePicker({ item, onSelect, pickerRef }: Pick<DemoProps, "item" | "onSelect" | "pickerRef">) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const selected = examples.indexOf(item);
  const [cursor, setCursor] = useState<number | null>(null);
  const open = cursor !== null;

  useEffect(() => {
    if (!open) return;
    function dismiss(event: Event) {
      if (!root.current?.contains(event.target as Node)) setCursor(null);
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, [open]);

  function choose(index: number) {
    setCursor(null);
    if (index !== selected) onSelect(index);
    // Switching cases remounts Review. Return focus to the new trigger.
    requestAnimationFrame(() => pickerRef.current?.focus({ preventScroll: true }));
  }

  function navigate(event: KeyboardEvent<HTMLButtonElement>) {
    const last = examples.length - 1;
    switch (event.key) {
      case "ArrowDown": setCursor(open ? Math.min(cursor + 1, last) : selected); break;
      case "ArrowUp": setCursor(open ? Math.max(cursor - 1, 0) : selected); break;
      case "Home": setCursor(0); break;
      case "End": setCursor(last); break;
      case "Escape": setCursor(null); break;
      case "Tab": setCursor(null); return;
      case "Enter":
      case " ":
        if (!open) return;
        choose(cursor);
        break;
      default: {
        if (event.ctrlKey || event.metaKey || event.altKey || event.key.length !== 1) return;
        const index = examples.findIndex(entry => entry.exam[0].toLowerCase() === event.key.toLowerCase());
        if (index === -1) return;
        setCursor(index);
      }
    }
    event.preventDefault();
  }

  return <div ref={root} className={d.select}>
    <button type="button" role="combobox" aria-label="Choose a sample report" ref={pickerRef}
      aria-expanded={open} aria-controls={id} aria-haspopup="listbox"
      aria-activedescendant={open ? id + "-" + cursor : undefined}
      onClick={() => setCursor(open ? null : selected)} onKeyDown={navigate}>
      {item.exam}<ChevronDown size={14} aria-hidden="true"/>
    </button>
    <ul id={id} role="listbox" aria-label="Sample reports" className={d.options} hidden={!open}>
      {examples.map((entry, i) => <li key={entry.exam} role="option" id={id + "-" + i}
        aria-selected={i === selected} data-active={i === cursor}
        onPointerMove={() => setCursor(i)} onMouseDown={event => event.preventDefault()} onClick={() => choose(i)}>
        {entry.exam}{i === selected && <Check size={15} aria-hidden="true"/>}
      </li>)}
    </ul>
  </div>;
}

function Review({ item, outcome, onOutcome, onReset, onSelect, pickerRef }: DemoProps) {
  const [full, setFull] = useState(true);
  const [pending, setPending] = useState<Outcome | null>(null);
  const [applied, setApplied] = useState(false);
  const [view, setView] = useState<DialogView | null>(null);
  const [original, setOriginal] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const modal = useRef<HTMLDialogElement>(null);
  const highlight = useRef<HTMLElement>(null);
  const { check } = item;
  const links = caseLinks(item, outcome);
  const order = impressionOrder(outcome);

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
    review?.scrollIntoView({ block:"nearest" });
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
        <CasePicker item={item} onSelect={onSelect} pickerRef={pickerRef}/>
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
          <button className={outcome ? d.secondary : d.apply} aria-haspopup="dialog" onClick={() => open("resolve")}>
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
        <button aria-haspopup="dialog" onClick={() => open(full && !outcome && !applied ? "draft" : "report")} className={d.expand}>Full report <Maximize2 size={13}/></button>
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
        <button className={applied || (full && !outcome) ? d.secondary : d.apply} onClick={() => {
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
  const pickerRef = useRef<HTMLButtonElement>(null);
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
    <div className={s.stage}>
      <LineWaves />
      <div className={s.split}>
        <section className={s.hero} aria-labelledby="intro">
          <h1 id="intro">The AI workspace <span>for radiologists,</span> <span>designed by radiologists.</span></h1>
          <p>Becquerel drafts your impression and flags associated findings worth a second look.</p>
        </section>
        <section id="sample" tabIndex={-1} className={d.sample} aria-label="Interactive demo">
          <h2 className={d.sr}>Interactive demo</h2>
          <Review item={item} key={index + "/" + revision} pickerRef={pickerRef}
            outcome={outcome} onOutcome={setOutcome}
            onSelect={selectCase} onReset={() => selectCase(index)} />
          <div className={d.below}>
            <a href="#becqi"><MessageCircle/> Ask Becqi <ArrowDown/></a>
            <a href="#learn"><BookOpen/> Learn <ArrowDown/></a>
          </div>
        </section>
      </div>
    </div>
    <CaseLearning item={item} answer={outcome?.answer} />
    <SecondLook onSelect={selectCase} />
  </>;
}
