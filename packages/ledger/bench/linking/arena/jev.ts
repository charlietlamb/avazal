import { appendFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { FetchHttpClient } from "@effect/platform";
import { Config, Duration, Effect, Layer, Option, Schema } from "effect";
import { charsUpperBoundUsd } from "../../../src/links/budget";
import { FakeJudgeLive } from "../../../src/links/fake-judge";
import {
  JEV_INPUT_USD_PER_MILLION,
  JEV_URL,
  makeJevJudge,
} from "../../../src/links/jev-judge";
import { LinkJudge } from "../../../src/links/judge";
import { cacheSpend, diskCachedJudge } from "../jev-disk";
import prior from "../results/jev-spend.json";
import { workItemCacheJudge } from "../work-item-cache";
import caps from "./caps.json";
import { ledgerJudge, ledgerSpend, openLedger } from "./spend-ledger";

export const JEV_CACHE = "bench/linking/.jev-cache";
const SPEND_LEDGER = "bench/linking/.jev-spend/ledger.jsonl";
export const GATED_RUNS = "bench/linking/results/gated-runs.jsonl";
export const ARENA_RESULTS = "bench/linking/results/arena";
export const ARENA_JUDGE = "jev-1.14.0";

const Caps = Schema.Struct({
  incrementalCapUsd: Schema.NonNegative,
  defaultApproachUsd: Schema.NonNegative,
  pool: Schema.Array(Schema.String),
  approaches: Schema.Record({ key: Schema.String, value: Schema.NonNegative }),
});
const { incrementalCapUsd, defaultApproachUsd, pool, approaches } =
  Schema.decodeUnknownSync(Caps)(caps);

export type JevMode = "live" | "cache" | "dry";

const cacheFile = (slug: string, repeat = 1) =>
  repeat === 1 ? `arena-${slug}.jsonl` : `arena-${slug}.r${repeat}.jsonl`;
const ARENA_PREFIX = /^arena-/u;
const CACHE_SUFFIX = /(\.r\d+)?\.jsonl$/u;
const slugOf = (file: string) =>
  file.replace(ARENA_PREFIX, "").replace(CACHE_SUFFIX, "");

export const spendOf = (file: string) =>
  cacheSpend(JEV_CACHE, (name) => name === file);

const poolUsd = Math.min(incrementalCapUsd, prior.capUsd - prior.usd);

const approachCapUsd = (slug: string) => approaches[slug] ?? defaultApproachUsd;

export const openingsOf = (dir: string, files: readonly string[]) =>
  [
    ...new Set([
      ...files,
      ...(existsSync(dir) ? readdirSync(dir) : []).filter(
        (name) => name.startsWith("arena-") && name.endsWith(".jsonl")
      ),
    ]),
  ].map((file) => ({
    source: file,
    slug: slugOf(file),
    usd: cacheSpend(dir, (name) => name === file).usd,
  }));

export const liveJevLayer = (
  slug: string,
  capUsd: number,
  run: string,
  file = cacheFile(slug)
) =>
  diskCachedJudge(join(JEV_CACHE, file)).pipe(
    Layer.provide(
      ledgerJudge(
        SPEND_LEDGER,
        slug,
        run,
        { slugUsd: capUsd, poolUsd },
        charsUpperBoundUsd(JEV_INPUT_USD_PER_MILLION)
      )
    ),
    Layer.provide(
      Layer.effect(
        LinkJudge,
        Effect.gen(function* () {
          yield* openLedger(SPEND_LEDGER, () =>
            openingsOf(JEV_CACHE, [...pool, file])
          );
          const apiKey = yield* Config.redacted("TYPESAFE_API_KEY");
          return yield* makeJevJudge({
            apiKey,
            model: ARENA_JUDGE,
            url: JEV_URL,
            timeout: Duration.seconds(15),
          });
        })
      ).pipe(Layer.provide(FetchHttpClient.layer))
    )
  );

export const jevMode = (dry: boolean) =>
  Config.option(Config.redacted("TYPESAFE_API_KEY")).pipe(
    Effect.map((key): JevMode => {
      if (dry) {
        return "dry";
      }
      return Option.isSome(key) ? "live" : "cache";
    })
  );

export const arenaJudge = (
  mode: JevMode,
  slug: string,
  run: string,
  repeat = 1
) => {
  const file = cacheFile(slug, repeat);
  if (mode === "dry") {
    return FakeJudgeLive;
  }
  if (mode === "cache") {
    return workItemCacheJudge(join(JEV_CACHE, file), ARENA_JUDGE);
  }
  return liveJevLayer(slug, approachCapUsd(slug), run, file);
};

export const runSpend = (slug: string, run: string) => {
  const spend = ledgerSpend(SPEND_LEDGER);
  return {
    run: spend.run(slug, run),
    slug: { capUsd: approachCapUsd(slug), ...spend.slug(slug) },
    pool: { capUsd: poolUsd, usd: spend.poolUsd },
  };
};

const receiptsOf = (slug: string) =>
  join(ARENA_RESULTS, slug, "receipts.jsonl");

export const appendReceipt = (slug: string, receipt: object) =>
  Effect.sync(() => {
    const path = receiptsOf(slug);
    mkdirSync(dirname(path), { recursive: true });
    appendFileSync(path, `${JSON.stringify(receipt)}\n`);
  });
