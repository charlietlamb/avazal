import type { LinkOp } from "../schema/link";
import { type IdentityTier, isHumanTier, type LinkTier } from "../schema/tier";

interface Assertion {
  readonly op: LinkOp;
  readonly seq: number;
  readonly tier: LinkTier | IdentityTier;
}

export const latest = <A extends { readonly seq: number }>(
  rows: readonly A[]
) =>
  rows.reduce<A | undefined>(
    (best, row) => (best === undefined || row.seq > best.seq ? row : best),
    undefined
  );

export const stands = (row: Assertion) =>
  row.op === "assert" || row.tier === "rejected";

export const machineRows = <A extends Assertion>(rows: readonly A[]) =>
  rows.filter((row) => !isHumanTier(row.tier));

export const decisionOf = <A extends Assertion>(rows: readonly A[]) => {
  const decision = latest(rows.filter((row) => isHumanTier(row.tier)));
  return decision && stands(decision) ? decision : undefined;
};
