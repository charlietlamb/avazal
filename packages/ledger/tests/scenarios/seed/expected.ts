import type { Roots, Row, Scenario } from "../catalogue/scenario";

export const expectedFor = (
  scenario: Scenario,
  roots: Roots,
  askOf: (row: Row) => string
) => {
  const view = scenario.sees(roots).charlie ?? { needsYou: [] };
  const rows = (group: keyof typeof view) =>
    (view[group] ?? []).map((row) => ({
      ask: askOf(row),
      action: row.action,
      reason: row.reason,
      shownAs: row.shownAs,
      chain: row.chain,
      cause: row.cause?.split(" ")[0],
    }));
  return {
    needsYou: rows("needsYou"),
    waiting: rows("waiting"),
    done: rows("done"),
  };
};
