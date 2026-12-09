import type { Arm, Kind, Score, Sections } from "./types";

const KINDS: readonly Kind[] = ["replies", "pushes", "triggers"];

const sum = (scores: readonly Score[], pick: (score: Score) => number) =>
  scores.reduce((total, score) => total + pick(score), 0);

const mean = (total: number, count: number, digits: number) =>
  count === 0 ? "–" : (total / count).toFixed(digits);

const percent = (part: number, whole: number) =>
  whole === 0 ? "–" : `${Math.round((100 * part) / whole)}%`;

const noiseKeys = (scores: readonly Score[]) => [
  ...new Set(scores.flatMap(({ noise }) => Object.keys(noise))),
];

const table = (header: readonly string[], rows: readonly string[][]) =>
  [
    `| ${header.join(" | ")} |`,
    `| ${header.map(() => "---").join(" | ")} |`,
    ...rows.map((row) => `| ${row.join(" | ")} |`),
  ].join("\n");

const caseTable = (scores: readonly Score[]) => {
  const keys = noiseKeys(scores);
  return table(
    ["case", "messages", "chars", "lines", "links", "voice", ...keys],
    scores.map((score) => [
      score.id,
      String(score.messages),
      mean(score.chars, score.messages, 0),
      mean(score.lines, score.messages, 1),
      `${score.linked}/${score.expected}`,
      score.voice === undefined ? "–" : String(score.voice),
      ...keys.map((key) => String(score.noise[key] ?? 0)),
    ])
  );
};

const metricsOf = (scores: readonly Score[]): Record<string, string> => ({
  cases: String(scores.length),
  messages: String(sum(scores, ({ messages }) => messages)),
  "mean chars": mean(
    sum(scores, ({ chars }) => chars),
    sum(scores, ({ messages }) => messages),
    0
  ),
  "mean lines": mean(
    sum(scores, ({ lines }) => lines),
    sum(scores, ({ messages }) => messages),
    1
  ),
  "link coverage": percent(
    sum(scores, ({ linked }) => linked),
    sum(scores, ({ expected }) => expected)
  ),
  ...(scores.some(({ voice }) => voice !== undefined)
    ? {
        "voice score (/100)": mean(
          sum(scores, ({ voice }) => voice ?? 0),
          scores.length,
          0
        ),
      }
    : {}),
  ...Object.fromEntries(
    noiseKeys(scores).map((key) => [
      key,
      String(sum(scores, ({ noise }) => noise[key] ?? 0)),
    ])
  ),
});

const summaryTable = (
  kind: Kind,
  before: readonly Score[] | undefined,
  after: readonly Score[] | undefined
) => {
  const left = before === undefined ? {} : metricsOf(before);
  const right = after === undefined ? {} : metricsOf(after);
  const metrics = [...new Set([...Object.keys(left), ...Object.keys(right)])];
  return [
    `### ${kind}`,
    table(
      ["metric", "before", "after"],
      metrics.map((metric) => [
        metric,
        left[metric] ?? "–",
        right[metric] ?? "–",
      ])
    ),
  ].join("\n\n");
};

export const renderReport = (
  arm: Arm,
  date: string,
  own: Sections,
  other: Sections
) => {
  const pair = (kind: Kind) =>
    arm === "before"
      ? ([own[kind], other[kind]] as const)
      : ([other[kind], own[kind]] as const);
  return [
    `# Ledger agent eval: ${arm} (${date})`,
    ...KINDS.flatMap((kind) => {
      const scores = own[kind];
      return scores === undefined
        ? []
        : [`## ${kind}: ${arm}`, caseTable(scores)];
    }),
    "## Before / after summary",
    ...KINDS.filter(
      (kind) => own[kind] !== undefined || other[kind] !== undefined
    ).map((kind) => summaryTable(kind, ...pair(kind))),
  ].join("\n\n");
};
