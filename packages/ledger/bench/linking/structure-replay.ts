import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { Duration, Effect } from "effect";
import { type JudgeDecision, LinkJudge } from "../../src/links/judge";
import hierarchy, { structure } from "./approaches/structure/index";
import {
  exactKey,
  type Scored,
  summarize,
} from "./approaches/structure/metrics";
import { variants } from "./approaches/structure/variants";
import { asOfView } from "./arena/as-of-view";
import type { LinkApproach } from "./arena/contract";
import { memoEmbedder } from "./arena/embedder";
import { arenaJudge, jevMode, runSpend } from "./arena/jev";
import { runIdentity } from "./arena/run-id";
import { arenaTier } from "./arena/tiers";
import { percentile } from "./cost";
import { identifierBearing } from "./paired-context";

process.chdir(resolve(import.meta.dir, "../.."));

const slug = "structure";
const tier = "L1";
const split = "dev";
const { values } = parseArgs({
  options: {
    live: { type: "boolean" },
    cache: { type: "boolean" },
    repeats: { type: "boolean" },
    "repeat-count": { type: "string" },
    variant: { type: "string", multiple: true },
  },
});
const repeatCount = Number(values["repeat-count"] ?? (values.repeats ? 3 : 0));
if (
  !Number.isSafeInteger(repeatCount) ||
  repeatCount < (values["repeat-count"] === undefined ? 0 : 1) ||
  (values.repeats && values["repeat-count"] !== undefined)
) {
  throw new Error("Choose --repeats or supply a positive --repeat-count");
}
const repeats = repeatCount
  ? Array.from({ length: repeatCount }, (_, i) => i + 1)
  : [0];
const selected = variants.filter(
  (variant) => !values.variant || values.variant.includes(variant)
);
if (
  values.variant?.some((variant) => !selected.some((name) => name === variant))
) {
  throw new Error("Unknown structure variant");
}
if (values.live && values.cache) {
  throw new Error("Choose --live or --cache");
}
const mode = values.cache
  ? "cache"
  : await Effect.runPromise(jevMode(!values.live));
if (values.live && mode !== "live") {
  throw new Error("Live replay requires the configured arena credential");
}
const { focals, world } = await arenaTier(tier, split);
const gold = Map.groupBy(world.truth.links, ({ fromSubject }) => fromSubject);
const regression = new Set(
  world.set.workItems
    .filter(({ category }) => category.startsWith("regression"))
    .map(({ orgId }) => orgId)
);
const rows = focals.map((focal) => {
  const labels = gold.get(focal.subject) ?? [];
  return {
    focal,
    view: asOfView(world.inputs, world.set.people, focal),
    exact: new Set(labels.map(({ to, rel }) => exactKey(to, rel))),
    work: new Set(labels.map(({ workItem }) => workItem)),
    workFor: (subject: string) =>
      world.truth.itemsOf(subject).values().next().value ?? subject,
    tier: regression.has(focal.organizationId) ? "regression" : "scenarios",
    ids: identifierBearing(focal),
  };
});

const report = (scored: readonly Scored[]) =>
  ["all", "regression", "scenarios"].flatMap((family) =>
    [undefined, false, true].map((ids) => ({
      family,
      ids: ids ?? "all",
      ...summarize(
        scored.filter(
          (row) =>
            (family === "all" || row.tier === family) &&
            (ids === undefined || row.ids === ids)
        )
      ),
    }))
  );

const compare = (approach: LinkApproach, repeat: number) =>
  Effect.gen(function* () {
    const jev = yield* LinkJudge;
    const replicateGroup = approach.name.startsWith("structure-online-flat")
      ? "structure-online-flat"
      : approach.name;
    const replicate = repeat
      ? createHash("sha256")
          .update(`${replicateGroup}/${repeat}`)
          .digest("hex")
          .slice(0, 12)
      : undefined;
    const calls: JudgeDecision[] = [];
    const scored = yield* Effect.forEach(rows, (row) =>
      approach
        .decide(row.focal, row.view, {
          model: jev.model,
          decide: (state, questions) =>
            jev
              .decide(
                replicate
                  ? {
                      benchmarkReplicate: replicate,
                      ...(state as object),
                    }
                  : state,
                questions
              )
              .pipe(Effect.tap((call) => Effect.sync(() => calls.push(call)))),
        })
        .pipe(
          Effect.either,
          Effect.timed,
          Effect.map(([elapsed, outcome]) => ({
            ...row,
            decisions: outcome._tag === "Right" ? outcome.right : [],
            failure: outcome._tag === "Left" ? outcome.left.reason : undefined,
            ms: Duration.toMillis(elapsed),
          }))
        )
    );
    return {
      approach: approach.name,
      repeat,
      version: approach.version,
      model: jev.model,
      failures: scored.flatMap(({ failure }) => (failure ? [failure] : [])),
      p95Ms: percentile(
        scored.map(({ ms }) => ms),
        0.95
      ),
      calls: calls.length,
      cached: calls.filter(({ cached }) => cached).length,
      usd: calls.reduce(
        (sum, call) => sum + (call.cached ? 0 : call.costUsd),
        0
      ),
      strata: report(scored),
    };
  });

const { runId } = runIdentity({
  run: slug,
  tier,
  split,
  mode,
  repeat: 1,
  startedAt: new Date().toISOString(),
});
const comparisons = await Effect.runPromise(
  Effect.forEach(
    repeats.flatMap((repeat) =>
      selected.map((variant) => ({ repeat, variant }))
    ),
    ({ repeat, variant }) =>
      compare(variant === "hierarchy" ? hierarchy : structure(variant), repeat)
  ).pipe(
    Effect.provide(arenaJudge(mode, slug, runId)),
    Effect.provide(memoEmbedder)
  )
);
const spend = runSpend(slug, runId);
console.log(
  JSON.stringify(
    {
      tier,
      split,
      mode,
      comparisons,
      receipt: {
        slug,
        capUsd: spend.slug.capUsd,
        approachUsd: spend.slug.usd,
        freshUsd: spend.run.usd,
        freshCalls: spend.run.attempts - spend.run.failed,
        failedAttempts: spend.run.failed,
      },
    },
    null,
    2
  )
);
