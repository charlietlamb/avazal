import { Effect, Schema } from "effect";
import type { LinkInput } from "../../../src/links/link-input";
import { asOfView } from "../arena/as-of-view";
import type { LinkDecision } from "../arena/contract";
import { type EventVerdict, goldAsOf, scoreEvent } from "../arena/event-score";
import { arenaTier, TIERS } from "../arena/tiers";
import { percentile } from "../cost";
import { type Bucket, bucketOf } from "./buckets";
import { loadRun } from "./run-file";
import { STRATA, type Stratum, stratumOf } from "./strata";
import { wilson } from "./wilson";

if (process.env.LEDGER_OPEN_CONFIRM) {
  throw new Error("trail-dev reads dev only; unset LEDGER_OPEN_CONFIRM");
}

const [tierArg, ...files] = process.argv.slice(2);
const tier = Schema.decodeUnknownSync(Schema.Literal(...TIERS))(tierArg);
const verbose = process.env.TRAIL_VERBOSE === "1";

interface Judged {
  readonly asOf: boolean;

  readonly bucket?: Bucket;
  readonly live: readonly LinkDecision[];
  readonly stratum: Stratum;
  readonly verdict: EventVerdict;
}

const { world, focals } = await arenaTier(tier, "dev");
const goldOf = (focal: LinkInput) =>
  world.truth.links.filter(({ fromSubject }) => fromSubject === focal.subject);
const firstSeen = new Map<string, string>();
for (const { subject, occurredAt } of world.inputs) {
  const seen = firstSeen.get(subject);
  if (!seen || Date.parse(occurredAt) < Date.parse(seen)) {
    firstSeen.set(subject, occurredAt);
  }
}
const asOfGoldOf = goldAsOf(
  world.truth.links.map(({ fromSubject, to, rel, workItem }) => ({
    from: fromSubject,
    to,
    rel,
    workItem,
  })),
  (subject) => firstSeen.get(subject)
);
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
const visibleOf = (focal: LinkInput) =>
  visibility.get(focal.id) ?? (() => true);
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
  const visible = visibleOf(focal);
  const verdict = scoreEvent(gold, decisions, world.truth.itemsOf);
  return {
    stratum: stratumOf(focal),
    verdict,
    asOf: scoreEvent(asOfGoldOf(focal.subject), decisions, world.truth.itemsOf)
      .d1,
    live: decisions.filter(({ abstain }) => !abstain),
    ...(verdict.d1
      ? {}
      : {
          bucket: bucketOf(gold, decisions, world.truth.itemsOf, visible),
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

const d1Of = (
  judged: readonly Judged[],
  hit: (each: Judged) => boolean = ({ verdict }) => verdict.d1
) => {
  const hits = judged.filter(hit).length;
  const ci = wilson(hits, judged.length);
  return {
    n: judged.length,
    d1: pct(hits, judged.length),
    lo: pct(ci.lo * judged.length, judged.length),
    hi: pct(ci.hi * judged.length, judged.length),
  };
};

const strataOf = (judged: readonly Judged[], hit?: (each: Judged) => boolean) =>
  Object.fromEntries(
    STRATA.flatMap((stratum) => {
      const cell = judged.filter((each) => each.stratum === stratum);
      return cell.length ? [[stratum, d1Of(cell, hit)]] : [];
    })
  );

const reportOf = (file: string) =>
  Effect.gen(function* () {
    const run = yield* loadRun(file, {
      tier,
      split: "dev",
      focalIds: focals.map(({ id }) => id),
    });
    const judged = focals.map((focal) =>
      judge(focal, run.decisionsOf(focal.id))
    );
    const share = (measure: keyof EventVerdict) =>
      pct(
        judged.filter(({ verdict }) => verdict[measure]).length,
        judged.length
      );
    const live = judged.flatMap((each) => each.live);
    return {
      file,
      runId: run.runId,
      mode: run.mode,
      ...d1Of(judged),
      asOf: d1Of(judged, ({ asOf }) => asOf),
      legacy: share("legacy"),
      exactOnly: share("exactOnly"),
      workShare: pct(
        live.filter(({ level }) => level === "work").length,
        live.length
      ),
      ledgerUsd: run.spendUsd,
      p95Ms: percentile(run.ms, 0.95),
      strata: strataOf(judged),
      strataAsOf: strataOf(judged, ({ asOf }) => asOf),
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
  });

for (const file of files) {
  const report = await Effect.runPromise(reportOf(file));
  process.stdout.write(`${JSON.stringify(report)}\n`);
}
