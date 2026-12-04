import type { LinkDecision } from "../../arena/contract";

export interface Scored {
  readonly decisions: readonly LinkDecision[];
  readonly exact: ReadonlySet<string>;
  readonly ids: boolean;
  readonly tier: string;
  readonly work: ReadonlySet<string>;
  readonly workFor: (subject: string) => string;
}

const ratio = (num: number, den: number) =>
  den ? +(num / den).toFixed(4) : null;

const measure = (rows: readonly Scored[], level: LinkDecision["level"]) => {
  let correct = 0;
  let predicted = 0;
  let gold = 0;
  for (const row of rows) {
    const targets = new Set(
      row.decisions
        .filter((decision) => decision.level === level && !decision.abstain)
        .map(({ target, relation }) =>
          level === "work" ? row.workFor(target) : exactKey(target, relation)
        )
    );
    predicted += targets.size;
    gold += row[level].size;
    correct += [...targets].filter((target) => row[level].has(target)).length;
  }
  return {
    correct,
    predicted,
    gold,
    precision: ratio(correct, predicted),
    recall: ratio(correct, gold),
  };
};

export const exactKey = (target: string, relation: string) =>
  `${target}\n${relation}`;

const abstained = (row: Scored) =>
  row.decisions.some(({ level, abstain }) => level === "exact" && abstain);
const hasExact = (row: Scored) =>
  row.decisions.some(({ level, abstain }) => level === "exact" && !abstain);

export const summarize = (rows: readonly Scored[]) => ({
  n: rows.length,
  work: measure(rows, "work"),
  exact: measure(rows, "exact"),
  exactAbstainAccuracy: ratio(
    rows.filter((row) =>
      row.exact.size === 0 ? abstained(row) : hasExact(row)
    ).length,
    rows.length
  ),
  exactNegativeAbstainRecall: ratio(
    rows.filter((row) => row.exact.size === 0 && abstained(row)).length,
    rows.filter(({ exact }) => exact.size === 0).length
  ),
});
