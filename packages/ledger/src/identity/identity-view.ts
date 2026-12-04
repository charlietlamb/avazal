import { decisionOf, latest, machineRows, stands } from "../links/precedence";
import type { IdentityTier } from "../schema/tier";
import type { IdentityRow } from "./identity-row";

export interface CurrentIdentity {
  readonly applied: boolean;
  readonly confidence: number;
  readonly personId: string;
  readonly tier: IdentityTier;
}

const appliable = (tier: IdentityTier) =>
  tier === "verified" || tier === "confirmed";

const joinOf = (rows: readonly IdentityRow[]) =>
  decisionOf(rows) ?? latest(machineRows(rows));

const outranks = (left: IdentityRow, right: IdentityRow) =>
  left.tier === right.tier ? left.seq > right.seq : left.tier === "confirmed";

export const identityView = (
  rows: readonly IdentityRow[]
): readonly CurrentIdentity[] => {
  const joins = [...Map.groupBy(rows, (row) => row.personId).values()]
    .map(joinOf)
    .filter((row): row is IdentityRow => row !== undefined && stands(row));
  const applied = joins
    .filter((row) => appliable(row.tier))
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
