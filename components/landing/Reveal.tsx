"use client";

import { useInView } from "motion/react";
import { useRef, type CSSProperties, type ReactNode } from "react";

// Content remains visible before hydration. Only the first entrance is animated.
export function Reveal({ className, children, delay = 0 }: {
  className: string;
  children: ReactNode;
  delay?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const entered = useInView(ref, { once: true });
  return <div ref={ref} className={className} data-entered={entered}
    style={delay ? { "--enter-delay": delay + "ms" } as CSSProperties : undefined}>
    {children}
  </div>;
}
