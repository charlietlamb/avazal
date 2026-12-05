import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Cause, Effect, Schema } from "effect";
import { LinkJudge } from "../../../src/links/judge";
import { identifierBearing } from "../paired-context";
import { asOfView } from "./as-of-view";
import type { LinkApproach } from "./contract";
import { decideRow } from "./decide";
import { memoEmbedder } from "./embedder";
import { approachLeaks } from "./isolation";
import {
  ARENA_RESULTS,
  appendReceipt,
  arenaJudge,
  jevMode,
  runSpend,
} from "./jev";
import { runIdentity } from "./run-id";
import { scoreArena } from "./score";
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

const leaks = approachLeaks(slug);
if (leaks.length) {
  throw new Error(
    `approaches/${slug} can reach gold or reads files directly:\n${leaks.join("\n")}`
  );
}
const approach = await loadApproach();
const { world, focals, familyOf } = await arenaTier(tier, split);
const mode = await Effect.runPromise(jevMode(dry));
const startedAt = new Date().toISOString();
const { runId, file } = runIdentity({
  run,
  tier,
  split,
  mode,
  repeat,
  startedAt,
});
const path = join(ARENA_RESULTS, slug, file);
const receipt = {
  runId,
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
const spendSince = () => runSpend(slug, runId);
await Effect.runPromise(
  appendReceipt(slug, { ...receipt, at: startedAt, status: "started" })
);

const program = Effect.gen(function* () {
  const jev = yield* LinkJudge;
  return yield* Effect.forEach(focals, (focal) =>
    decideRow(
      approach,
      focal,
      asOfView(world.inputs, world.set.people, focal),
      jev
    )
  );
}).pipe(
  Effect.provide(arenaJudge(mode, slug, runId, repeat)),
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
      reason: Cause.pretty(exit.cause),
      spend: spendSince(),
    })
  );
  throw new Error(`Arena run aborted: ${Cause.pretty(exit.cause)}`);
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
  rows: rows.map(({ focal, decisions, calls, failedCalls, ms, failure }) => ({
    focal: focal.subject,
    id: focal.id,
    family: familyOf(focal),
    idBearing: identifierBearing(focal),
    decisions,
    jevCalls: calls.length,
    failedCalls,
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
    failedCalls: result.score.failedCalls,
    spend: spendSince(),
  })
);
process.stdout.write(`${path}\n`);
