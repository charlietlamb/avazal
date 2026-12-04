import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { Duration, Effect, Schema } from "effect";
import { type JudgeDecision, LinkJudge } from "../../../src/links/judge";
import { identifierBearing } from "../paired-context";
import { asOfView } from "./as-of-view";
import type { JevClient, LinkApproach } from "./contract";
import { memoEmbedder } from "./embedder";
import {
  appendReceipt,
  approachCapUsd,
  arenaJudge,
  cacheFile,
  jevMode,
  spendOf,
} from "./jev";
import { type ArenaRow, scoreArena } from "./score";
import { arenaTier, SPLITS, TIERS } from "./tiers";

const RESULTS = "bench/linking/results/arena";

const arg = (name: string) => {
  const at = process.argv.indexOf(`--${name}`);
  return at === -1 ? undefined : process.argv[at + 1];
};
const Slug = Schema.String.pipe(Schema.pattern(/^[a-z0-9-]+$/u));
const {
  approach: slug,
  variant,
  tier,
  split,
} = Schema.decodeUnknownSync(
  Schema.Struct({
    approach: Slug,
    variant: Schema.optional(Slug),
    tier: Schema.Literal(...TIERS),
    split: Schema.Literal(...SPLITS),
  })
)({
  approach: arg("approach"),
  variant: arg("variant"),
  tier: arg("tier"),
  split: arg("split"),
});
const dry = process.argv.includes("--dry");
const run = variant ? `${slug}.${variant}` : slug;

const loadApproach = async (): Promise<LinkApproach> => {
  const module: {
    readonly default?: Partial<LinkApproach>;
    readonly variants?: Readonly<Record<string, Partial<LinkApproach>>>;
  } =
    slug === "baseline"
      ? { default: (await import("./baseline")).baseline }
      : await import(`../approaches/${slug}/index.ts`);
  const loaded = variant ? module.variants?.[variant] : module.default;
  if (typeof loaded?.decide !== "function") {
    throw new Error(
      `bench/linking/approaches/${slug}/index.ts must export ${variant ? `variants["${variant}"]` : "a default"} LinkApproach`
    );
  }
  return loaded as LinkApproach;
};

const metered = (jev: JevClient, calls: JudgeDecision[]): JevClient => ({
  model: jev.model,
  decide: (state, questions) =>
    jev
      .decide(state, questions)
      .pipe(Effect.tap((decision) => Effect.sync(() => calls.push(decision)))),
});

const approach = await loadApproach();
const arena = await arenaTier(tier, split);
const mode = await Effect.runPromise(jevMode(dry));
const before = spendOf(cacheFile(slug));
const { world, focals, familyOf } = arena;

const program = Effect.gen(function* () {
  const jev = yield* LinkJudge;
  return yield* Effect.forEach(focals, (focal) => {
    const calls: JudgeDecision[] = [];
    return approach
      .decide(
        focal,
        asOfView(world.inputs, world.set.people, focal),
        metered(jev, calls)
      )
      .pipe(
        Effect.either,
        Effect.timed,
        Effect.map(
          ([duration, outcome]): ArenaRow => ({
            focal,
            calls,
            ms: Math.round(Duration.toMillis(duration)),
            decisions: outcome._tag === "Right" ? outcome.right : [],
            ...(outcome._tag === "Left"
              ? { failure: outcome.left.message }
              : {}),
          })
        )
      );
  });
}).pipe(
  Effect.provide(arenaJudge(mode, slug)),
  Effect.provide(memoEmbedder),
  Effect.withSpan("Arena.run")
);

const rows = await Effect.runPromise(program);
const after = spendOf(cacheFile(slug));
const result = {
  approach: approach.name,
  version: approach.version,
  tier,
  split,
  mode,
  score: scoreArena(world, familyOf, rows),
  rows: rows.map(({ focal, decisions, calls, ms, failure }) => ({
    focal: focal.subject,
    id: focal.id,
    family: familyOf(focal),
    idBearing: identifierBearing(focal),
    decisions,
    jevCalls: calls.length,
    ms,
    ...(failure ? { failure } : {}),
  })),
};
const text = `${JSON.stringify(result, null, 1)}\n`;
const path = `${RESULTS}/${run}-${tier}-${split}-${mode}.json`;
mkdirSync(RESULTS, { recursive: true });
writeFileSync(path, text);
await Effect.runPromise(
  appendReceipt({
    at: new Date().toISOString(),
    corpus: `arena-${tier}`,
    split,
    approach: slug,
    ...(variant ? { variant } : {}),
    version: approach.version,
    mode,
    head: execFileSync("git", ["rev-parse", "HEAD"], {
      encoding: "utf8",
    }).trim(),
    result: path,
    resultSha256: createHash("sha256").update(text).digest("hex"),
    focals: rows.length,
    failed: result.score.failed,
    jevCalls: result.score.jevCalls,
    spend: {
      capUsd: approachCapUsd(slug),
      approachUsd: after.usd,
      freshUsd: after.usd - before.usd,
      freshCalls: after.calls - before.calls,
    },
  })
);
process.stdout.write(`${path}\n`);
