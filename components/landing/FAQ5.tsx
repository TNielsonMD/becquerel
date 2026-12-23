"use client";

// React Bits Pro · FAQ 5, with Becquerel links and CSS modules.
import { useId, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight, ArrowUpRight, Minus, Plus } from "lucide-react";
import { Aurora } from "./Aurora";
import { Reveal } from "./Reveal";
import f from "./faq.module.css";

const faqs = [
  {
    q: "Who Can Use Becquerel?",
    a: "Becquerel is in a closed institutional beta. Only invited participants at partner institutions can log in. We aren’t accepting applications.",
  },
  {
    q: "Does Becquerel Read Images?",
    a: "Becquerel reviews your report text. You interpret the images, verify any discrepancies, and decide which changes to keep.",
    href: "#second-look", cta: "Explore Second Look",
  },
  {
    q: "Can I Draft Just the Impression?",
    a: "Yes. Impression Only drafts a prioritized impression and can flag major contradictions. Full Review adds Second Look, suggested edits, and case-linked teaching.",
    href: "#sample", cta: "Compare modes",
  },
  {
    q: "Can Becqi Change My Report?",
    a: "Becqi can explain a finding, suggest wording, and find relevant articles. You review the suggestions and decide what goes into the report.",
    href: "#becqi", cta: "Ask Becqi",
  },
  {
    q: "What Stays in My Library?",
    a: "You can save teaching topics and article references for later. Your Library excludes the report and the chat. In this demo, saves last until you reload the page.",
    href: "#learn", cta: "Explore Learn",
  },
  {
    q: "Can I Try It Without an Account?",
    a: "Yes. The demo uses fictional reports and prepared responses. Switch cases, compare modes, apply or undo changes, and try saving a paper. No upload is needed.",
    href: "#sample", cta: "Try a case",
  },
];

export function FAQ5() {
  const id = useId();
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(0);
  return <section id="questions" className={f.section} aria-labelledby="faq-title">
    <Aurora/>
    <Reveal className={f.heading}>
      <h2 id="faq-title">Frequently Asked Questions</h2>
      <p>Want to see how it works? <a href="#sample">Try the demo <ArrowRight size={16}/></a></p>
    </Reveal>
    <div className={f.items}>
      {faqs.map((faq, i) => {
        const isOpen = open === i;
        const panelId = id + "-answer-" + i;
        const Icon = isOpen ? Minus : Plus;
        return <Reveal key={faq.q} className={f.row} delay={i * 40}>
          <h3>
            <button type="button" aria-expanded={isOpen} aria-controls={panelId}
              onClick={() => setOpen(isOpen ? -1 : i)}>
              {faq.q} <Icon size={16} aria-hidden="true"/>
            </button>
          </h3>
          <div id={panelId} inert={!isOpen}>
            <AnimatePresence initial={false}>
              {isOpen && <motion.div className={f.answer}
                initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: reduce ? 0 : .35, ease: [.22, 1, .36, 1] }}>
                <p>{faq.a}
                  {faq.cta && <a href={faq.href}>{faq.cta} <ArrowUpRight size={14} aria-hidden="true"/></a>}
                </p>
              </motion.div>}
            </AnimatePresence>
          </div>
        </Reveal>;
      })}
    </div>
  </section>;
}
