// Prepared examples only. No clinical or analytics API receives the report.
export type Reading = { title: string; year: number; doi: string };
type Link = {
  label: string;
  source: string;
  impression: string;
  phrase: string;
};

export type Outcome = Omit<Link, "label"> & {
  label: string;
  summary: string;
  answer: string;
  first?: boolean;
};

export type Example = {
  exam: string;
  indication: string;
  report: string;
  // The first passage is the one the reader can update on a second look.
  links: [Link, Link];
  check: {
    title: string;
    description: string;
    why: string;
    action: string;
    outcomes: Outcome[];
  };
  prompts: [string, string, string];
  answers: [string, string];
  topic: string;
  pearl: string;
  associations: string[];
  articles: Reading[];
};

export function caseLinks(item: Example, outcome: Outcome | null): Example["links"] {
  if (!outcome) return item.links;
  const { source, impression, phrase } = outcome;
  return [{ label: item.links[0].label, source, impression, phrase }, item.links[1]];
}

export function impressionOrder(outcome: Outcome | null) {
  return outcome?.first ? [0, 1] as const : [1, 0] as const;
}

export function reportText(item: Example, outcome: Outcome | null, applied: boolean) {
  const report = outcome ? item.report.replace(item.links[0].source, outcome.source) : item.report;
  if (!applied) return report;
  const links = caseLinks(item, outcome);
  const bullets = impressionOrder(outcome).map((i, n) => (n + 1) + ". " + links[i].impression);
  return report + "\n\nIMPRESSION:\n" + bullets.join("\n");
}
