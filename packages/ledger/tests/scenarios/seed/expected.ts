import type { Roots, Scenario } from "../catalogue/scenario";

export const expectedFor = (
  scenario: Scenario,
  roots: Roots,
  askOf: (root: string) => string
) => {
  const view = scenario.sees(roots).charlie ?? { needsYou: [] };
  const rows = (group: keyof typeof view) =>
    (view[group] ?? []).map(({ root, shownAs, chain, cause }) => ({
      ask: askOf(root),
      shownAs,
      chain,
      cause: cause?.split(" ")[0],
    }));
  return {
    needsYou: rows("needsYou"),
    waiting: rows("waiting"),
    done: rows("done"),
  };
};
