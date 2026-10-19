import type { Bar, CaseResult } from "./classify-scorecard";

const F1_BAR = 0.8;

export const isLabelCase = (result: Pick<CaseResult, "case">) =>
  result.case.category === "label" || result.case.expected.labels !== undefined;

const expectedLabels = (result: CaseResult) =>
  result.case.expected.labels ?? [];

const ratio = (hits: number, total: number) => (total === 0 ? 1 : hits / total);

const labelBar = (results: readonly CaseResult[], name: string): Bar => {
  const expected = (r: CaseResult) => expectedLabels(r).includes(name);
  const got = (r: CaseResult) => r.labels.includes(name);
  const truePositives = results.filter((r) => expected(r) && got(r)).length;
  const precision = ratio(truePositives, results.filter(got).length);
  const recall = ratio(truePositives, results.filter(expected).length);
  const f1 =
    precision + recall === 0
      ? 0
      : (2 * precision * recall) / (precision + recall);
  return {
    name: `Label ${name}: F1 (precision / recall)`,
    target: `F1 >= ${F1_BAR}`,
    value: `${f1.toFixed(2)} (${precision.toFixed(2)} / ${recall.toFixed(2)}, ${results.filter(expected).length} expected)`,
    pass: f1 >= F1_BAR,
  };
};

export const labelBars = (
  results: readonly CaseResult[],
  labelNames: readonly string[]
): readonly Bar[] =>
  labelNames.map((name) => labelBar(results.filter(isLabelCase), name));

const sameLabels = (result: CaseResult) =>
  [...result.labels].sort().join(",") ===
  [...expectedLabels(result)].sort().join(",");

const scores = (result: CaseResult) =>
  Object.entries(result.labelScores)
    .map(([name, probability]) => `${name} ${probability.toFixed(2)}`)
    .join(", ") || "-";

export const labelMissTable = (results: readonly CaseResult[]) => {
  const misses = results.filter((r) => isLabelCase(r) && !sameLabels(r));
  return misses.length === 0
    ? "None."
    : [
        "| Case | Expected | Got | Source | Probabilities |",
        "|---|---|---|---|---|",
        ...misses.map(
          (r) =>
            `| ${r.case.id} | ${expectedLabels(r).join(", ") || "-"} | ${r.labels.join(", ") || "-"} | ${r.source} | ${scores(r)} |`
        ),
      ].join("\n");
};
