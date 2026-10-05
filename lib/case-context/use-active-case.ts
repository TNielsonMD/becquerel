"use client";
import { useState } from "react";
import { advanceCaseContext } from "./derive";
import type { ActiveCaseContext, WorkspaceCaseState } from "./types";

/** Derive during render so a send event always sees the state on screen, without effect lag. */
export function useActiveCaseContext(state: WorkspaceCaseState, caseGeneration: number) {
  const [value, setValue] = useState<{ context: ActiveCaseContext | null; generation: number }>({ context: null, generation: caseGeneration });
  const context = advanceCaseContext(value.context, state, value.generation !== caseGeneration);
  if (context !== value.context || value.generation !== caseGeneration) setValue({ context, generation: caseGeneration });
  return context;
}
