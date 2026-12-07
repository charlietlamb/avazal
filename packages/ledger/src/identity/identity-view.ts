import { decisionOf, latest, machineRows, stands } from "../links/precedence";
import type { IdentityTier } from "../schema/tier";
import type { IdentityRow } from "./identity-row";
import { autoLinks } from "./match/match-rules";

export interface CurrentIdentity {
  readonly applied: boolean;
  readonly confidence: number;
  readonly personId: string;
  readonly tier: IdentityTier;
}

const RANK: Readonly<Record<IdentityTier, number>> = {
  confirmed: 3,
  verified: 2,
  inferred: 1,
  rejected: 0,
};

const appliable = (row: IdentityRow) =>
  row.tier === "inferred" ? autoLinks(row.confidence) : RANK[row.tier] > 1;

const joinOf = (rows: readonly IdentityRow[]) =>
  decisionOf(rows) ?? latest(machineRows(rows));

const outranks = (left: IdentityRow, right: IdentityRow) =>
  left.tier === right.tier
    ? left.seq > right.seq
    : RANK[left.tier] > RANK[right.tier];

export const identityView = (
  rows: readonly IdentityRow[]
): readonly CurrentIdentity[] => {
  const joins = [...Map.groupBy(rows, (row) => row.personId).values()]
    .map(joinOf)
    .filter((row): row is IdentityRow => row !== undefined && stands(row));
  const applied = joins
    .filter(appliable)
    .reduce<IdentityRow | undefined>(
      (best, row) => (best === undefined || outranks(row, best) ? row : best),
      undefined
    );
  return joins
    .map((row) => ({
      personId: row.personId,
      tier: row.tier,
      confidence: row.confidence,
      applied: row === applied,
    }))
    .toSorted((left, right) => (left.personId < right.personId ? -1 : 1));
};
