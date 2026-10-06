export type ImpressionPresentation = 'compact' | 'expanded' | 'collapsed';
export type BecqiDisplayState = 'minimized' | 'open' | 'focus';
export const IMPRESSION_MIN = 112;
export const BECQI_MIN = 300;
export const SPLIT_DIVIDER = 12;
export function boundedImpressionHeight(height: number, available: number) {
  return Math.max(IMPRESSION_MIN, Math.min(height, Math.max(IMPRESSION_MIN, available - BECQI_MIN - SPLIT_DIVIDER)));
}
export function impressionHeight(available: number, mode: ImpressionPresentation, ratio: number | null) {
  if (mode === 'collapsed') return 56;
  return boundedImpressionHeight(ratio !== null ? available * ratio : mode === 'expanded' ? available * .58 : Math.min(260, available * .32), available);
}
export function minimizedImpressionHeight(available: number, mode: ImpressionPresentation) {
  if (mode === 'collapsed') return 56;
  return Math.max(IMPRESSION_MIN, Math.min(available * (mode === 'expanded' ? .8 : .53), available - 96));
}
