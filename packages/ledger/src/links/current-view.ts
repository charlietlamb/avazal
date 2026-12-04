import { type RelationClass, relationClass } from "../schema/relation";
import { isHumanTier, type LogTier } from "../schema/tier";
import type { LogRow } from "./log-row";
import { decisionOf, latest, machineRows, stands } from "./precedence";

export interface ViewEdge {
  readonly basis: string;
  readonly confidence: number;
  readonly decided: boolean;
  readonly from: string;
  readonly key: string;
  readonly rel: string;
  readonly relClass: RelationClass;
  readonly tier: LogTier;
  readonly to: string;
}

const numeric = new Intl.Collator("en", { numeric: true });

const byVersion = (left: string, right: string) =>
  numeric.compare(left, right) || Number(left > right) - Number(left < right);

const newestVersion = (rows: readonly LogRow[]) =>
  rows.reduce<string | undefined>(
    (best, { linkerVersion }) =>
      best === undefined || byVersion(linkerVersion, best) > 0
        ? linkerVersion
        : best,
    undefined
  );

const machineOf = (rows: readonly LogRow[]) => {
  const machine = machineRows(rows);
  const version = newestVersion(machine);
  return latest(machine.filter((row) => row.linkerVersion === version));
};

const edgeOf = (row: LogRow | undefined): ViewEdge | undefined =>
  row && stands(row)
    ? {
        key: row.key,
        from: row.from,
        to: row.to,
        rel: row.rel,
        relClass: relationClass(row.rel),
        tier: row.tier,
        confidence: row.confidence,
        basis: row.decidedBy ?? row.method,
        decided: isHumanTier(row.tier),
      }
    : undefined;

export const currentView = (
  rows: readonly LogRow[]
): ReadonlyMap<string, ViewEdge | undefined> => {
  const byKey = Map.groupBy(rows, (row) => row.key);
  const blocked = [...byKey.values()].some(
    (keyRows) => decisionOf(keyRows)?.tier === "rejected"
  );
  return new Map(
    [...byKey].map(([key, keyRows]) => [
      key,
      edgeOf(decisionOf(keyRows) ?? (blocked ? undefined : machineOf(keyRows))),
    ])
  );
};
