import type { Verdict } from "@avazal/schema/ambient/verdict";
import type { OwedGroup } from "@avazal/schema/assistant/owed";

export type Claim = "nobody" | "viewer" | "someone_else";

export interface OwedAfter {
  readonly answered: boolean;
  readonly claim: Claim;
  readonly teamReplied: boolean;
  readonly viewerReplied: boolean;
}

const replied = (verdict: Verdict, after: OwedAfter) =>
  after.viewerReplied || (verdict.owed === "customer" && after.teamReplied);

const settled = (verdict: Verdict, after: OwedAfter) =>
  verdict.owed === null || replied(verdict, after) || after.answered;

export const isOwed = (verdict: Verdict, after: OwedAfter) =>
  !settled(verdict, after) && after.claim !== "someone_else";

export const owedGroup = (
  verdict: Verdict,
  after: OwedAfter
): OwedGroup | null => {
  if (settled(verdict, after)) {
    return null;
  }
  if (verdict.owed === "customer") {
    return after.claim === "viewer" ? "yours" : "customers";
  }
  return after.claim === "someone_else" ? null : "yours";
};
