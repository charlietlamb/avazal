import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Duration, Effect, Schema } from "effect";
import { type JudgeDecision, LinkJudge } from "../../../src/links/judge";
import { identifierBearing } from "../paired-context";
import { asOfView } from "./as-of-view";
import type { JevClient, LinkApproach } from "./contract";
import { memoEmbedder } from "./embedder";
import {
  ARENA_RESULTS,
  appendReceipt,
  arenaJudge,
  jevMode,
  slugSpend,
} from "./jev";
import { type ArenaRow, scoreArena } from "./score";
import { arenaTier, SPLITS, TIERS } from "./tiers";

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
  repeat,
} = Schema.decodeUnknownSync(
  Schema.Struct({
    approach: Slug,
    variant: Schema.optional(Slug),
    tier: Schema.Literal(...TIERS),
    split: Schema.Literal(...SPLITS),
    repeat: Schema.NumberFromString.pipe(Schema.int(), Schema.between(1, 9)),
  })
)({
  approach: arg("approach"),
  variant: arg("variant"),
  tier: arg("tier"),
  split: arg("split"),
  repeat: arg("repeat") ?? "1",
});
const dry = process.argv.includes("--dry");
const run = variant ? `${slug}.${variant}` : slug;

const loadApproach = async (): Promise<LinkApproach> => {
  const module: {
    readonly default?: Partial<LinkApproach>;
    readonly variants?: Readonly<Record<string, Partial<LinkApproach>>>;
  } =
    slug === "baseline"
      ? await import("./baseline")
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
const { world, focals, familyOf } = arenaTier(tier, split);
const mode = await Effect.runPromise(jevMode(dry));
const startedAt = new Date().toISOString();
const path = join(
  ARENA_RESULTS,
  slug,
  `${run}-${tier}-${split}-${mode}-r${repeat}-${startedAt.replace(/[:.]/gu, "-")}.json`
);
const receipt = {
  runId: `${run}@${startedAt}`,
  corpus: `arena-${tier}`,
  split,
  approach: slug,
  ...(variant ? { variant } : {}),
  repeat,
  version: approach.version,
  mode,
  head: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
  result: path,
  focals: focals.length,
};
const before = slugSpend(slug);
const spendSince = () => {
  const after = slugSpend(slug);
  return {
    ...after,
    freshUsd: after.usd - before.usd,
    freshAttempts: after.attempts - before.attempts,
    freshFailed: after.failed - before.failed,
  };
};
await Effect.runPromise(
  appendReceipt(slug, { ...receipt, at: startedAt, status: "started" })
);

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
  Effect.provide(arenaJudge(mode, slug, repeat)),
  Effect.provide(memoEmbedder),
  Effect.withSpan("Arena.run")
);

const exit = await Effect.runPromiseExit(program);
if (exit._tag === "Failure") {
  await Effect.runPromise(
    appendReceipt(slug, {
      ...receipt,
      at: new Date().toISOString(),
      status: "aborted",
      spend: spendSince(),
    })
  );
  throw new Error("Arena run aborted", { cause: exit.cause });
}
const rows = exit.value;
const result = {
  approach: approach.name,
  version: approach.version,
  tier,
  split,
  mode,
  repeat,
  score: scoreArena(world, familyOf, rows),
  rows: rows.map(({ focal, decisions, calls, ms, failure }) => ({
    focal: focal.subject,
    id: focal.id,
    family: familyOf(focal),
    idBearing: identifierBearing(focal),
    decisions,
    jevCalls: calls.length,
    costUsd: calls.reduce((sum, call) => sum + call.costUsd, 0),
    ms,
    ...(failure ? { failure } : {}),
  })),
};
const text = `${JSON.stringify(result, null, 1)}\n`;
mkdirSync(join(ARENA_RESULTS, slug), { recursive: true });
writeFileSync(path, text, { flag: "wx" });
await Effect.runPromise(
  appendReceipt(slug, {
    ...receipt,
    at: new Date().toISOString(),
    status: result.score.failed ? "incomplete" : "completed",
    resultSha256: createHash("sha256").update(text).digest("hex"),
    failed: result.score.failed,
    jevCalls: result.score.jevCalls,
    spend: spendSince(),
  })
);
process.stdout.write(`${path}\n`);
