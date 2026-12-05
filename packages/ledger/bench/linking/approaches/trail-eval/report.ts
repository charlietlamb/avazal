import { readFileSync } from "node:fs";
import { Schema } from "effect";
import type { LinkInput } from "../../../../src/links/link-input";
import { asOfView } from "../../arena/as-of-view";
import type { LinkDecision } from "../../arena/contract";
import { MEASURES, scoreEvent } from "../../arena/event-score";
import { arenaTier, TIERS } from "../../arena/tiers";
import { percentile } from "../../cost";
import { type Bucket, bucketOf } from "./buckets";
import { STRATA, stratumOf } from "./strata";
import { wilson } from "./wilson";

if (process.env.LEDGER_OPEN_CONFIRM) {
  throw new Error("trail-eval reads dev only; unset LEDGER_OPEN_CONFIRM");
}

const [tierArg, ...files] = process.argv.slice(2);
const tier = Schema.decodeUnknownSync(Schema.Literal(...TIERS))(tierArg);
const verbose = process.env.TRAIL_VERBOSE === "1";

interface Row {
  readonly costUsd: number;
  readonly decisions: readonly LinkDecision[];
  readonly id: string;
  readonly ms: number;
}

const { world, focals } = await arenaTier(tier, "dev");
const goldOf = (focal: LinkInput) =>
  world.truth.links.filter(({ fromSubject }) => fromSubject === focal.subject);
const visibleOf = (focal: LinkInput) => {
  const subjects = new Set(
    asOfView(world.inputs, world.set.people, focal).events.map(
      ({ subject }) => subject
    )
  );
  return (subject: string) => subjects.has(subject);
};
const visibility = new Map(focals.map((focal) => [focal.id, visibleOf(focal)]));
const pct = (hit: number, n: number) =>
  n ? Math.round((1000 * hit) / n) / 10 : 0;

const reportOf = (file: string) => {
  const { rows, split, tier: runTier } = JSON.parse(
    readFileSync(file, "utf8")
  ) as { rows: Row[]; split: string; tier: string };
  if (split !== "dev" || runTier !== tier) {
    throw new Error(`${file} is ${runTier}/${split}, expected ${tier}/dev`);
  }
  const byId = new Map(rows.map((row) => [row.id, row]));
  const strata = new Map<string, { hit: number; n: number }>();
  const buckets = new Map<Bucket, number>();
  const totals = Object.fromEntries(MEASURES.map((m) => [m, 0]));
  const examples: object[] = [];
  let links = 0;
  let workLinks = 0;
  for (const focal of focals) {
    const decisions = byId.get(focal.id)?.decisions ?? [];
    const gold = goldOf(focal);
    const verdict = scoreEvent(gold, decisions, world.truth.itemsOf);
    for (const measure of MEASURES) {
      totals[measure] = (totals[measure] ?? 0) + (verdict[measure] ? 1 : 0);
    }
    const live = decisions.filter(({ abstain }) => !abstain);
    links += live.length;
    workLinks += live.filter(({ level }) => level === "work").length;
    const stratum = strataKey(focal);
    const cell = strata.get(stratum) ?? { hit: 0, n: 0 };
    strata.set(stratum, {
      hit: cell.hit + (verdict.d1 ? 1 : 0),
      n: cell.n + 1,
    });
    if (!verdict.d1) {
      const bucket = bucketOf(
        gold,
        decisions,
        world.truth.itemsOf,
        visibility.get(focal.id) ?? (() => true)
      );
      buckets.set(bucket, (buckets.get(bucket) ?? 0) + 1);
      if (verbose) {
        examples.push({
          bucket,
          stratum,
          subject: focal.subject,
          text: (focal.text ?? focal.title ?? "").slice(0, 160),
          gold: gold.map(({ rel, to }) => `${rel}->${to}`),
          emitted: live.map(
            ({ level, relation, target }) => `${level[0]}:${relation}->${target}`
          ),
        });
      }
    }
  }
  const ms = rows.map(({ ms: each }) => each).sort((a, b) => a - b);
  const n = focals.length;
  const d1 = totals.d1 ?? 0;
  const ci = wilson(d1, n);
  return {
    file,
    n,
    d1: pct(d1, n),
    d1Lo: pct(ci.lo * n, n),
    d1Hi: pct(ci.hi * n, n),
    legacy: pct(totals.legacy ?? 0, n),
    exactOnly: pct(totals.exactOnly ?? 0, n),
    workShare: pct(workLinks, links),
    costUsd: rows.reduce((sum, row) => sum + row.costUsd, 0),
    p95Ms: percentile(ms, 0.95),
    strata: Object.fromEntries(
      STRATA.flatMap((stratum) => {
        const cell = strata.get(stratum);
        if (!cell) {
          return [];
        }
        const bound = wilson(cell.hit, cell.n);
        return [
          [
            stratum,
            {
              n: cell.n,
              d1: pct(cell.hit, cell.n),
              lo: pct(bound.lo * cell.n, cell.n),
            },
          ],
        ];
      })
    ),
    buckets: Object.fromEntries(buckets),
    ...(verbose ? { examples } : {}),
  };
};

const strataKey = stratumOf;

for (const file of files) {
  process.stdout.write(`${JSON.stringify(reportOf(file))}\n`);
}
