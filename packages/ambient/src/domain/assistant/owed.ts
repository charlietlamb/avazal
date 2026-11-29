import type { Verdict } from "@avazal/schema/ambient/verdict";

export type Claim = "nobody" | "viewer" | "someone_else";

export interface OwedAfter {
  readonly answered: boolean;
  readonly claim: Claim;
  readonly teamReplied: boolean;
  readonly viewerReplied: boolean;
}

const replied = (verdict: Verdict, after: OwedAfter) =>
  after.viewerReplied || (verdict.owed === "customer" && after.teamReplied);

export const isOwed = (verdict: Verdict, after: OwedAfter) =>
  verdict.owed !== null &&
  !replied(verdict, after) &&
  !after.answered &&
  after.claim !== "someone_else";
