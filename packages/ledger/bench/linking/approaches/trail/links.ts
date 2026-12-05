import type { LinkDecision } from "../../arena/contract";
import { shapeOf } from "./relation";

export interface Pick {
  readonly confidence: number;
  readonly evidence: readonly string[];
  readonly target: string;
}

export const linksOf = (
  source: string,
  picks: readonly Pick[]
): LinkDecision[] =>
  picks.map(({ target, confidence, evidence }) => ({
    ...shapeOf(source, target, picks.length > 1),
    target,
    confidence,
    evidence: [...evidence],
  }));

export const traced = (
  target: string,
  confidence: number,
  evidence: readonly string[]
): LinkDecision => ({
  level: "exact",
  relation: "discusses",
  target,
  confidence,
  abstain: true,
  evidence: [...evidence],
});
