import { readFileSync } from "node:fs";
import { Schema } from "effect";
import type { LinkInput } from "../../../../src/links/link-input";
import { asOfView } from "../../arena/as-of-view";
import type { LinkDecision } from "../../arena/contract";
import { type EventVerdict, scoreEvent } from "../../arena/event-score";
import { arenaTier, TIERS } from "../../arena/tiers";
import { percentile } from "../../cost";
import { type Bucket, bucketOf } from "./buckets";
import { STRATA, type Stratum, stratumOf } from "./strata";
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

interface Judged {
  readonly bucket?: Bucket;
  readonly live: readonly LinkDecision[];
  readonly stratum: Stratum;
  readonly verdict: EventVerdict;
}

const { world, focals } = await arenaTier(tier, "dev");
const goldOf = (focal: LinkInput) =>
  world.truth.links.filter(({ fromSubject }) => fromSubject === focal.subject);
const visibility = new Map(
  focals.map((focal) => {
    const subjects = new Set(
      asOfView(world.inputs, world.set.people, focal).events.map(
        ({ subject }) => subject
      )
    );
    return [focal.id, (subject: string) => subjects.has(subject)] as const;
  })
);
const pct = (hit: number, n: number) =>
  n ? Math.round((1000 * hit) / n) / 10 : 0;
const count = <K>(keys: readonly K[]) =>
  [...Map.groupBy(keys, (key) => key)].map(
    ([key, same]) => [key, same.length] as const
  );

const judge = (
  focal: LinkInput,
  decisions: readonly LinkDecision[]
): Judged => {
  const gold = goldOf(focal);
  const verdict = scoreEvent(gold, decisions, world.truth.itemsOf);
  return {
    stratum: stratumOf(focal),
    verdict,
    live: decisions.filter(({ abstain }) => !abstain),
    ...(verdict.d1
      ? {}
      : {
          bucket: bucketOf(
            gold,
            decisions,
            world.truth.itemsOf,
            visibility.get(focal.id) ?? (() => true)
          ),
        }),
  };
};

const exampleOf = (focal: LinkInput, { bucket, stratum, live }: Judged) => ({
  bucket,
  stratum,
  subject: focal.subject,
  text: (focal.text ?? focal.title ?? "").slice(0, 160),
  gold: goldOf(focal).map(({ rel, to }) => `${rel}->${to}`),
  emitted: live.map(
    ({ level, relation, target }) => `${level[0]}:${relation}->${target}`
  ),
});

const strataOf = (judged: readonly Judged[]) =>
  Object.fromEntries(
    STRATA.flatMap((stratum) => {
      const cell = judged.filter((each) => each.stratum === stratum);
      const hit = cell.filter(({ verdict }) => verdict.d1).length;
      return cell.length
        ? [
            [
              stratum,
              {
                n: cell.length,
                d1: pct(hit, cell.length),
                lo: pct(wilson(hit, cell.length).lo * cell.length, cell.length),
              },
            ],
          ]
        : [];
    })
  );

const reportOf = (file: string) => {
  const run = JSON.parse(readFileSync(file, "utf8")) as {
    rows: Row[];
    split: string;
    tier: string;
  };
  if (run.split !== "dev" || run.tier !== tier) {
    throw new Error(
      `${file} is ${run.tier}/${run.split}, expected ${tier}/dev`
    );
  }
  const byId = new Map(run.rows.map((row) => [row.id, row.decisions]));
  const judged = focals.map((focal) => judge(focal, byId.get(focal.id) ?? []));
  const n = focals.length;
  const share = (measure: keyof EventVerdict) =>
    pct(judged.filter(({ verdict }) => verdict[measure]).length, n);
  const d1 = judged.filter(({ verdict }) => verdict.d1).length;
  const live = judged.flatMap((each) => each.live);
  const ci = wilson(d1, n);
  return {
    file,
    n,
    d1: share("d1"),
    d1Lo: pct(ci.lo * n, n),
    d1Hi: pct(ci.hi * n, n),
    legacy: share("legacy"),
    exactOnly: share("exactOnly"),
    workShare: pct(
      live.filter(({ level }) => level === "work").length,
      live.length
    ),
    costUsd: run.rows.reduce((sum, row) => sum + row.costUsd, 0),
    p95Ms: percentile(
      run.rows.map(({ ms }) => ms),
      0.95
    ),
    strata: strataOf(judged),
    buckets: Object.fromEntries(
      count(judged.flatMap(({ bucket }) => (bucket ? [bucket] : [])))
    ),
    ...(verbose
      ? {
          examples: focals.flatMap((focal, i) => {
            const each = judged[i];
            return each?.bucket ? [exampleOf(focal, each)] : [];
          }),
        }
      : {}),
  };
};

for (const file of files) {
  process.stdout.write(`${JSON.stringify(reportOf(file))}\n`);
}
