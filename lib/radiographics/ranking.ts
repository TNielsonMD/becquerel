import type { ConceptImportance } from "./types";

export const RANKING_WEIGHTS = { primary: .30, major: .20, supporting: .08, semantic: .30, subspecialty: .08, modality: .04 } as const;
export function transparentHybridScore(input: { overlaps: ConceptImportance[]; semanticSimilarity: number; subspecialtyMatch?: boolean; modalityMatch?: boolean }) {
  const conceptScore = input.overlaps.reduce((sum, importance) => sum + RANKING_WEIGHTS[importance], 0);
  const semanticScore = Math.max(0, Math.min(1, input.semanticSimilarity));
  return { conceptScore, semanticScore, total: conceptScore + semanticScore * RANKING_WEIGHTS.semantic + (input.subspecialtyMatch ? RANKING_WEIGHTS.subspecialty : 0) + (input.modalityMatch ? RANKING_WEIGHTS.modality : 0) };
}
