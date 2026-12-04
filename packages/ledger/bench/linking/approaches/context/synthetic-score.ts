import type { LinkDecision } from "../../arena/contract";

export interface SyntheticGold {
  readonly exact?: Pick<LinkDecision, "relation" | "target">;
  readonly work?: string;
}

export interface SyntheticRow {
  readonly decisions: readonly LinkDecision[];
  readonly family: string;
  readonly gold: SyntheticGold;
}

const counts = <T>(
  rows: readonly SyntheticRow[],
  truth: (gold: SyntheticGold) => T | undefined,
  picks: (decisions: readonly LinkDecision[]) => readonly T[],
  matches: (a: T, b: T) => boolean
) => {
  let expected = 0;
  let selected = 0;
  let hits = 0;
  let negatives = 0;
  let abstained = 0;
  for (const { gold, decisions } of rows) {
    const target = truth(gold);
    const choices = picks(decisions);
    selected += choices.length;
    if (target === undefined) {
      negatives++;
      abstained += Number(choices.length === 0);
    } else {
      expected++;
      hits += Number(choices.some((choice) => matches(target, choice)));
    }
  }
  return { expected, selected, hits, negatives, abstained };
};

export const scoreSynthetic = (rows: readonly SyntheticRow[]) => ({
  work: counts(
    rows,
    ({ work }) => work,
    (decisions) =>
      decisions.flatMap(({ level, target, abstain }) =>
        level === "work" && !abstain ? [target] : []
      ),
    (a, b) => a === b
  ),
  exact: counts(
    rows,
    ({ exact }) => exact,
    (decisions) =>
      decisions.filter(({ level, abstain }) => level === "exact" && !abstain),
    (a, b) => a.target === b.target && a.relation === b.relation
  ),
});
