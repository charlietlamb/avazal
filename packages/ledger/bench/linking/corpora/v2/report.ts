import { readFileSync } from "node:fs";
import { Schema } from "effect";
import { LinkDecision } from "../../arena/contract";
import { MEASURES, type Measure, scoreEvent } from "../../arena/event-score";
import { percentile } from "../../cost";
import { clopperLower, ratio, wilson } from "../../tally";
import { RELEASE } from "./release";
import { PROPOSED_WEIGHTS, STRATA, type Stratum } from "./spec";
import { v2Arena } from "./tier";

const RunFile = Schema.Struct({
  approach: Schema.String,
  tier: Schema.Literal("V2"),
  split: Schema.Literal("dev", "test"),
  rows: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      decisions: Schema.Array(LinkDecision),
      costUsd: Schema.Number,
      ms: Schema.Number,
      failure: Schema.optional(Schema.String),
    })
  ),
});

const path = process.argv[2];
if (!path) {
  throw new Error(
    "usage: bun bench/linking/corpora/v2/report.ts <arena-run.json>"
  );
}
const run = Schema.decodeUnknownSync(Schema.parseJson(RunFile))(
  readFileSync(path, "utf8")
);
const { world, focals, familyOf } = v2Arena(run.split);
const rows = new Map(run.rows.map((row) => [row.id, row]));

const interval = (correct: number, n: number) => ({
  n,
  correct,
  pct: ratio(correct, n),
  wilson95: wilson(correct, n),
  clopperPearson95:
    n === 0
      ? null
      : [
          clopperLower(correct, n, 0.025),
          1 - clopperLower(n - correct, n, 0.025),
        ],
  lowerOneSided95: clopperLower(correct, n),
});

const verdicts = focals.map((focal) => {
  const row = rows.get(focal.id);
  const gold = world.truth.links.filter(
    ({ fromSubject }) => fromSubject === focal.subject
  );
  const verdict = row
    ? scoreEvent(gold, row.failure ? [] : row.decisions, world.truth.itemsOf)
    : undefined;
  return {
    stratum: familyOf(focal) as Stratum,
    gold: gold.length > 0,
    verdict,
    row,
  };
});

const measureOf = (measure: Measure, scope: typeof verdicts) =>
  interval(
    scope.filter(({ verdict }) => verdict?.[measure]).length,
    scope.length
  );

const scopeOf = (stratum: Stratum) =>
  verdicts.filter((v) => v.stratum === stratum);

const strata = Object.fromEntries(
  STRATA.map((stratum) => {
    const scope = scopeOf(stratum);
    return [
      stratum,
      {
        withGold: scope.filter(({ gold }) => gold).length,
        ...Object.fromEntries(MEASURES.map((m) => [m, measureOf(m, scope)])),
      },
    ];
  })
);

const weighted = Object.fromEntries(
  MEASURES.map((measure) => {
    const total = STRATA.reduce((sum, s) => sum + PROPOSED_WEIGHTS[s], 0);
    const value = STRATA.reduce((sum, stratum) => {
      const pct = measureOf(measure, scopeOf(stratum)).pct ?? 0;
      return sum + (PROPOSED_WEIGHTS[stratum] / total) * pct;
    }, 0);
    return [measure, Math.round(value * 10_000) / 10_000];
  })
);

const scored = verdicts.flatMap(({ row }) => (row ? [row] : []));
process.stdout.write(
  `${JSON.stringify(
    {
      release: RELEASE.version,
      approach: run.approach,
      split: run.split,
      focals: focals.length,
      missingRows: focals.length - scored.length,
      failedRows: scored.filter(({ failure }) => failure).length,
      overall: Object.fromEntries(
        MEASURES.map((m) => [m, measureOf(m, verdicts)])
      ),
      weightedProvisional: weighted,
      strata,
      costUsd: scored.reduce((sum, { costUsd }) => sum + costUsd, 0),
      msP50: percentile(
        scored.map(({ ms }) => ms),
        0.5
      ),
      msP95: percentile(
        scored.map(({ ms }) => ms),
        0.95
      ),
    },
    null,
    1
  )}\n`
);
