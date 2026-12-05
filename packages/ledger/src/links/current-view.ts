import type { RelationClass } from "../schema/relation";
import { isHumanTier, type LogTier } from "../schema/tier";
import type { LogRow } from "./log-row";
import { relationClass } from "./model/seed-model";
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

export const byVersion = (left: string, right: string) =>
  numeric.compare(left, right) || Number(left > right) - Number(left < right);

type AssertionVersion = Pick<LogRow, "linkerVersion" | "op" | "seq" | "tier">;

const newestVersion = (rows: readonly AssertionVersion[]) =>
  rows.reduce<string | undefined>(
    (best, { linkerVersion }) =>
      best === undefined || byVersion(linkerVersion, best) > 0
        ? linkerVersion
        : best,
    undefined
  );

const machineOf = <A extends AssertionVersion>(rows: readonly A[]) => {
  const machine = machineRows(rows);
  const version = newestVersion(machine);
  return latest(machine.filter((row) => row.linkerVersion === version));
};

export const winningAssertion = <A extends AssertionVersion>(
  rows: readonly A[],
  blocked = false
) => {
  const row = decisionOf(rows) ?? (blocked ? undefined : machineOf(rows));
  return row && stands(row) ? row : undefined;
};

const edgeOf = (row: LogRow | undefined): ViewEdge | undefined =>
  row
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

const slotOf = (row: LogRow) =>
  `${row.key}:${isHumanTier(row.tier) ? "decision" : "machine"}`;

const supersedes = (row: LogRow, held: LogRow | undefined) =>
  held === undefined ||
  isHumanTier(row.tier) ||
  byVersion(row.linkerVersion, held.linkerVersion) >= 0;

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
      edgeOf(winningAssertion(keyRows, blocked)),
    ])
  );
};

export const viewsAt = (rows: readonly LogRow[], seqs: readonly number[]) => {
  const ordered = rows.toSorted((left, right) => left.seq - right.seq);
  const held = new Map<string, LogRow>();
  let next = 0;
  return seqs
    .toSorted((left, right) => left - right)
    .map((at) => {
      let row = ordered[next];
      while (row && row.seq <= at) {
        if (supersedes(row, held.get(slotOf(row)))) {
          held.set(slotOf(row), row);
        }
        next += 1;
        row = ordered[next];
      }
      return { at, view: currentView([...held.values()]) };
    });
};
