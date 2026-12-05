import type { LinkRel } from "../../../../src/links/link";
import { subjectKind } from "../../../../src/links/subject-kind";
import type { LinkDecision } from "../../arena/contract";
import { shapeOf } from "./relation";

export interface Pick {
  readonly confidence: number;
  readonly evidence: readonly string[];
  readonly relation?: LinkRel;
  readonly target: string;
}

const LISTED = "cue:title-line";

const manyOf = (source: string, picks: readonly Pick[]) =>
  (subjectKind(source) === "pr"
    ? picks.filter(({ evidence }) => evidence.includes(LISTED))
    : picks
  ).length > 1;

export const linksOf = (
  source: string,
  picks: readonly Pick[],
  listed?: number
): LinkDecision[] =>
  picks.map(({ target, confidence, evidence, relation }) => ({
    ...shapeOf(
      source,
      target,
      listed === undefined ? manyOf(source, picks) : listed > 1
    ),
    ...(relation ? { relation, level: "exact" as const } : {}),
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
