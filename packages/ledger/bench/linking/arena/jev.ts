import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { FetchHttpClient } from "@effect/platform";
import { Config, Duration, Effect, Layer, Option, Schema } from "effect";
import { budgetedJudge, charsUpperBoundUsd } from "../../../src/links/budget";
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

export const JEV_CACHE = "bench/linking/.jev-cache";
export const GATED_RUNS = "bench/linking/results/gated-runs.jsonl";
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

export const cacheFile = (slug: string) => `arena-${slug}.jsonl`;
const inPool = (name: string) =>
  name.startsWith("arena-") || pool.includes(name);

export const spendOf = (file: string) =>
  cacheSpend(JEV_CACHE, (name) => name === file);

export const headroomUsd = (file: string, capUsd: number) => {
  const pooled = cacheSpend(JEV_CACHE, inPool).usd;
  const all = cacheSpend(JEV_CACHE, (name) => !name.endsWith(".lock.jsonl"));
  return Math.min(
    capUsd - spendOf(file).usd,
    incrementalCapUsd - pooled,
    prior.capUsd - Math.max(prior.usd + pooled, all.usd)
  );
};

export const approachCapUsd = (slug: string) =>
  approaches[slug] ?? defaultApproachUsd;

export const liveJevLayer = (file: string, maxUsd: number) =>
  diskCachedJudge(join(JEV_CACHE, file)).pipe(
    Layer.provide(
      budgetedJudge({
        maxCalls: 20_000,
        maxUsd,
        estimateUsd: charsUpperBoundUsd(JEV_INPUT_USD_PER_MILLION),
      })
    ),
    Layer.provide(
      Layer.effect(
        LinkJudge,
        Effect.gen(function* () {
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

export const arenaJudge = (mode: JevMode, slug: string) => {
  const file = cacheFile(slug);
  if (mode === "dry") {
    return FakeJudgeLive;
  }
  if (mode === "cache") {
    return workItemCacheJudge(join(JEV_CACHE, file), ARENA_JUDGE);
  }
  const maxUsd = headroomUsd(file, approachCapUsd(slug));
  if (!(maxUsd > 0)) {
    throw new Error(
      `No Jev headroom for ${slug}: approach cap ${approachCapUsd(slug)} USD in arena/caps.json, ${incrementalCapUsd} USD pool`
    );
  }
  mkdirSync(JEV_CACHE, { recursive: true });
  return liveJevLayer(file, maxUsd);
};

export const appendReceipt = (receipt: object) =>
  Effect.sync(() => appendFileSync(GATED_RUNS, `${JSON.stringify(receipt)}\n`));
