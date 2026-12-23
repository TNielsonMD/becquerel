"use client";

// React Bits Pro · AI Chat 3. A local, case-specific simulation with guided prompts.
import Image from "next/image";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useReducedMotion } from "motion/react";
import { ArrowDown, ArrowUpRight, BookOpen, MessagesSquare, RotateCcw, ScanSearch } from "lucide-react";
import type { Example } from "./case-model";
import { Reveal } from "./Reveal";
import c from "./becqi.module.css";

const promptIcons = [ScanSearch, MessagesSquare, BookOpen];

// Reveal complete words at a reading-friendly cadence, including the resource reply.
function useSmoothedText(target: string) {
  const reduce = useReducedMotion();
  const [text, setText] = useState("");

  useEffect(() => {
    if (!target || reduce) return;
    const chunks = target.match(/\S+\s*/g) ?? [];
    let shown = 0;
    let frame = 0;
    let last = performance.now();
    let received = 0;
    let next = last + 210;
    const tick = (now: number) => {
      const dt = Math.min(now - last, 64);
      last = now;
      if (now >= next && chunks.length) {
        received += (chunks.shift() ?? "").length;
        next = now + 52;
      }
      const behind = received - shown;
      if (behind > 0) {
        shown = Math.min(received, shown + behind * (1 - Math.exp(-dt / 180)) + 45 * dt / 1000);
        const cut = Math.floor(shown);
        const boundary = cut === target.length ? cut : Math.max(0, target.lastIndexOf(" ", cut));
        setText(target.slice(0, boundary));
      }
      if (shown < target.length) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, reduce]);

  return { text: reduce ? target : text, reset: () => setText("") };
}

// Follow a growing answer unless the reader has scrolled back to an earlier turn.
function useStickToBottom() {
  const ref = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const [showJump, setShowJump] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const sync = () => {
      const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
      stick.current = distance < 24;
      setShowJump(!stick.current);
    };
    const observer = new ResizeObserver(() => {
      if (stick.current) el.scrollTop = el.scrollHeight;
      sync();
    });
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    el.addEventListener("scroll", sync, { passive: true });
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", sync);
    };
  }, []);

  function jumpToLatest() {
    stick.current = true;
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
    setShowJump(false);
  }
  return { ref, showJump, jumpToLatest };
}

type Props = { item: Example; answer?: string; articles: ReactNode };

export function BecqiChat({ item, answer, articles }: Props) {
  const [messages, setMessages] = useState<number[]>([]);
  const suggestions = useRef<HTMLDivElement>(null);
  const restart = useRef<HTMLButtonElement>(null);
  const { ref, showJump, jumpToLatest } = useStickToBottom();
  const replies = [answer ?? item.answers[0], item.answers[1], "I found two RadioGraphics articles related to this case."];
  const liveId = messages.at(-1);
  const target = liveId === undefined ? "" : replies[liveId];
  const { text, reset } = useSmoothedText(target);
  const streaming = text !== target;
  const remaining = item.prompts.map((_, i) => i).filter(i => !messages.includes(i));

  function send(id: number) {
    reset();
    jumpToLatest();
    setMessages(current => [...current, id]);
    requestAnimationFrame(() => {
      const next = suggestions.current?.querySelector("button") ?? restart.current;
      next?.focus({ preventScroll: true });
    });
  }

  function clear() {
    reset();
    jumpToLatest();
    setMessages([]);
    requestAnimationFrame(() => suggestions.current?.querySelector("button")?.focus({ preventScroll: true }));
  }

  return <Reveal className={c.chat} delay={70}>
    <header className={c.head} data-writing={streaming}>
      <Image src="/brand/mark.webp" width={32} height={32} alt="" unoptimized/>
      <strong>Becqi</strong>
      {streaming && <span className={c.writing}>Writing…</span>}
      <span className={c.exam}>{item.exam}</span>
      {!!messages.length && <button type="button" ref={restart} title="Restart chat" aria-label="Restart chat"
        onClick={clear}><RotateCcw size={16}/></button>}
    </header>
    <div className={c.viewport}>
      <div className={c.transcript} ref={ref} role="region" aria-label="Sample chat with Becqi"
        tabIndex={messages.length ? 0 : -1}>
        <div className={c.turns}>
          {!messages.length && <div className={c.welcome}>
            <div><ScanSearch size={16}/> {item.indication}</div>
            <p>I have your findings and draft impression. What would you like to explore?</p>
          </div>}
          {messages.map(id => {
            const typing = liveId === id && streaming;
            return <div className={c.turn} key={id}>
              <p className={c.message}>{item.prompts[id]}</p>
              <p className={c.answer} aria-hidden={typing} data-typing={typing}>{typing ? text : replies[id]}</p>
              {id === 2 && !typing && <div className={c.articles}>{articles}</div>}
            </div>;
          })}
        </div>
      </div>
      {showJump && <button type="button" className={c.jump} aria-label="Jump to latest message" onClick={jumpToLatest}>
        <ArrowDown size={16}/>
      </button>}
      <span className={c.sr} role="status">{streaming ? "Becqi is writing." : target}</span>
    </div>
    <div ref={suggestions} role="group" aria-label="Example questions" className={c.prompts}>
      {remaining.map(id => {
        const Icon = promptIcons[id];
        return <button key={id} type="button" onClick={() => send(id)}>
          <Icon size={17} aria-hidden="true"/><span>{item.prompts[id]}</span><ArrowUpRight size={16} aria-hidden="true"/>
        </button>;
      })}
      {!remaining.length && <button type="button" onClick={clear}><RotateCcw size={16}/>Start a new chat</button>}
    </div>
  </Reveal>;
}
