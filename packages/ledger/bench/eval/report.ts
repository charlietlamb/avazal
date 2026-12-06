import type { ConfigReport } from "./evaluate";
import type { Prf, Scores } from "./metrics";

const pct = (value: number) => (value * 100).toFixed(1);

const prfCells = (value: Prf) =>
  `${pct(value.precision)} / ${pct(value.recall)} / ${pct(value.f1)}`;

const scoreRow = (label: string, scores: Scores) =>
  `| ${label} | ${prfCells(scores.crossDoc)} | ${prfCells(scores.pairwise)} | ${prfCells(scores.bcubed)} |`;

const HEADER = [
  "| config · view · org | cross-doc pairs P / R / F1 | all pairs P / R / F1 | B-cubed P / R / F1 |",
  "| --- | --- | --- | --- |",
];

const metricTable = (reports: readonly ConfigReport[]) => [
  ...HEADER,
  ...reports.flatMap((report) =>
    Object.entries(report.views).flatMap(([view, scored]) => [
      scoreRow(`**${report.config.name} · ${view}**`, scored.overall),
      ...Object.entries(scored.byOrg).map(([org, scores]) =>
        scoreRow(`${report.config.name} · ${view} · ${org}`, scores)
      ),
    ])
  ),
];

const recallTable = (reports: readonly ConfigReport[], dimension: string) => {
  const values = [
    ...new Set(
      reports.flatMap((report) =>
        Object.keys(report.views.suggested?.overall.recallBy[dimension] ?? {})
      )
    ),
  ].toSorted();
  return [
    `| ${dimension} | ${reports.map((report) => `${report.config.name} built`).join(" | ")} | ${reports.map((report) => `${report.config.name} +suggested`).join(" | ")} |`,
    `| --- |${" --- |".repeat(reports.length * 2)}`,
    ...values.map((value) => {
      const cell = (view: "built" | "suggested") => (report: ConfigReport) => {
        const bucket = report.views[view]?.overall.recallBy[dimension]?.[value];
        return bucket ? `${pct(bucket.recall)} (${bucket.total})` : "–";
      };
      return `| ${value} | ${reports.map(cell("built")).join(" | ")} | ${reports.map(cell("suggested")).join(" | ")} |`;
    }),
  ];
};

const judgeSection = (report: ConfigReport) => {
  if (!report.judge) {
    return [];
  }
  const { stats, shortlist } = report.judge;
  return [
    `### ${report.config.name} judge`,
    "",
    `- calls ${stats.calls}, errors ${stats.errors}${stats.errorReasons.length ? ` (${stats.errorReasons.join(", ")})` : ""}, models ${stats.models.join(", ")}, median ${stats.medianMillis} ms, p95 ${stats.p95Millis} ms`,
    `- candidates judged ${stats.candidates}, gold among them ${stats.goldAmongCandidates}; judge P ${pct(stats.precision)} / R ${pct(stats.recall)} at 0.5 (tp ${stats.tp}, fp ${stats.fp}, fn ${stats.fn})`,
    `- shortlist ceiling: ${shortlist.presented}/${shortlist.goldPairs} gold doc pairs shown to the judge (${pct(shortlist.ceiling)}%), ${shortlist.accepted} accepted`,
    `- docs with a gold partner: ${shortlist.docs.withGoldPartner}; any partner shown ${shortlist.docs.anyPartnerPresented}; any partner accepted ${shortlist.docs.anyPartnerAccepted}`,
    ...Object.entries(shortlist.byKind).map(
      ([kinds, row]) =>
        `  - ${kinds}: shown ${row.presented}/${row.gold} (${pct(row.ceiling)}%), accepted ${row.accepted}`
    ),
    "",
  ];
};

const errorSection = (report: ConfigReport) => {
  const suggested = report.views.suggested;
  if (!suggested) {
    return [];
  }
  return [
    `### Worst stories (${report.config.name}, +suggested)`,
    "",
    ...suggested.worstStories.flatMap((story) => [
      `- **${story.story}** ${story.title} (${story.family}; ${story.events} events in ${story.fragments} pieces, recall ${pct(story.recall)}%)`,
      ...story.parts
        .slice(0, 4)
        .map((part) => `  - ${part.size}× ${part.sample[0] ?? ""}`),
    ]),
    "",
    `### Worst false merges (${report.config.name}, +suggested)`,
    "",
    ...suggested.falseMerges.flatMap((merge) => [
      `- ${merge.size} events, ${merge.wrongPairs} wrong pairs: ${merge.mix.map((part) => `${part.story} ×${part.count}`).join(", ")}`,
      ...merge.mix
        .slice(0, 3)
        .map((part) => `  - ${part.story}: ${part.sample[0] ?? ""}`),
    ]),
    "",
  ];
};

export const summary = (stamp: string, reports: readonly ConfigReport[]) =>
  [
    `# Linking eval ${stamp}`,
    "",
    "Built = work_members as derived (part_of plus touches). +suggested = built plus inferred/auto judge edges treated as confirmed. Cross-doc pairs skip pairs inside one PR, ticket or thread.",
    "",
    ...metricTable(reports),
    "",
    "## Cross-doc pair recall",
    "",
    ...recallTable(reports, "explicitness"),
    "",
    ...recallTable(reports, "docKind"),
    "",
    ...recallTable(reports, "family"),
    "",
    ...recallTable(reports, "hardness"),
    "",
    "## Runs",
    "",
    ...reports.map(
      (report) =>
        `- ${report.config.name}: ${report.seconds}s, ${report.rounds} rounds, jobs ${report.jobs.map((row) => `${row.state}${row.reason ? `(${row.reason})` : ""} ${row.total}`).join(", ")}, works ${report.membership.works}, replies that are members ${report.membership.repliesThemselvesMembers}/${report.membership.repliesTotal}, suggestions ${report.suggestions.map((row) => `${row.org} ${row.correct}/${row.total} correct`).join(", ")}`
    ),
    "",
    ...reports.flatMap(judgeSection),
    ...reports
      .filter((report) => report.config.judge !== "none")
      .slice(-1)
      .flatMap(errorSection),
  ].join("\n");
