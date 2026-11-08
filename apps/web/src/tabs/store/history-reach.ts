export type HistoryStep = "PUSH" | "REPLACE" | "FORWARD" | "BACK" | "GO";

export const reachAfter = (
  reach: number,
  step: HistoryStep,
  index: number
): number => (step === "PUSH" ? index : Math.max(reach, index));
