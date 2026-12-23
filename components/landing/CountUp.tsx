"use client";

// React Bits Count Up, trimmed to its integer count mode.
// https://reactbits.dev/text-animations/count-up
// Copyright (c) 2026 David Haz. See public/react-bits-license.txt.
import { animate, cubicBezier, useInView, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";

const format = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const easeOut = cubicBezier(.33, 1, .68, 1);

export function CountUp({ to, duration = 1.5 }: { to: number; duration?: number }) {
  const textRef = useRef<HTMLSpanElement>(null);
  const inView = useInView(textRef, { once: true, amount: .4 });
  const reduce = useReducedMotion();
  const finalText = format.format(to);

  useEffect(() => {
    const text = textRef.current;
    if (!text) return;
    if (reduce) {
      text.textContent = finalText;
      return;
    }
    if (!inView) {
      text.textContent = "0";
      return;
    }
    const controls = animate(0, to, {
      duration, ease: easeOut,
      onUpdate: value => { text.textContent = format.format(value); },
      onComplete: () => { text.textContent = finalText; },
    });
    return () => controls.stop();
  }, [inView, to, duration, reduce, finalText]);

  return <strong aria-label={finalText}>
    <span aria-hidden="true" ref={textRef}>{finalText}</span>
  </strong>;
}
