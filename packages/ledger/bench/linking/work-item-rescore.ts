import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { Effect, Layer } from "effect";
import { runLinker } from "../../src/links/linker";
import { defaultPolicy, LinkPolicy } from "../../src/links/policy";
import { corpusNamed } from "./corpora";
import { worldOf } from "./corpus";
import frozen from "./results/frozen-confirm.json";
import { variantNamed } from "./variants";
import { workItemCacheJudge } from "./work-item-cache";
import { workItemReceipt } from "./work-item-receipts";
import { workItemReplayGroup, workItemReplayRules } from "./work-item-rules";
import { workItemScope } from "./work-item-score";

const corpora = ["confirm-spent", "hard", "avazal"];
const replay = async (
  corpus: string,
  path: string,
  embeddingCacheDir?: string
) => {
  const judge = workItemCacheJudge(path, frozen.judge);
  const { env } = await import("@huggingface/transformers");
  env.allowRemoteModels = false;
  if (embeddingCacheDir) {
    env.cacheDir = embeddingCacheDir;
  }
  const { LocalEmbedderLive } = await import("./local-embedder");
  const world = worldOf(await corpusNamed(corpus));
  const variant = variantNamed(frozen.variant);
  const result = await Effect.runPromise(
    runLinker(world.inputs, {
      ...variant.linker,
      members: world.set.people,
      groupsPerCall: 1,
      groupFilter: (group) => workItemReplayGroup(group, world.truth),
      ablate: { ...variant.linker.ablate, identity: true },
    }).pipe(
      Effect.provide(
        Layer.mergeAll(
          judge,
          Layer.succeed(LinkPolicy, { ...defaultPolicy, ...variant.policy }),
          LocalEmbedderLive()
        )
      )
    )
  );
  if (
    result.alarms.unembedded ||
    result.calls.some((call) => call.failure || !call.cached) ||
    result.decisions.some((decision) => decision.stage === "judge-failed")
  ) {
    throw new Error(`Incomplete cache-only replay for ${corpus}`);
  }
  return {
    corpus,
    mode: "cache-only-replay",
    scope: workItemScope,
    variant: frozen.variant,
    judge: frozen.judge,
    cacheHits: result.calls.length,
    cacheScope:
      "One held-out thread→PR/ticket shortlist per cache lookup; all rules share the same replay.",
    rules: workItemReplayRules(result.decisions, world.truth),
  };
};

export const runWorkItemRescore = async (args: string[]) => {
  const { values } = parseArgs({
    args,
    options: {
      corpus: { type: "string" },
      "receipt-only": { type: "boolean" },
      "cache-dir": {
        type: "string",
        default: fileURLToPath(new URL(".jev-cache", import.meta.url)),
      },
      "embedding-cache-dir": { type: "string" },
    },
  });
  if (values.corpus && !corpora.includes(values.corpus)) {
    throw new Error(
      `Expected --corpus confirm-spent, hard or avazal; got ${values.corpus}`
    );
  }
  const reports: (
    | ReturnType<typeof workItemReceipt>
    | Awaited<ReturnType<typeof replay>>
  )[] = [];
  for (const corpus of values.corpus ? [values.corpus] : corpora) {
    const cache = join(
      values["cache-dir"],
      `${corpus === "confirm-spent" ? "synthetic" : corpus}.jsonl`
    );
    const report = values["receipt-only"]
      ? workItemReceipt(corpus, worldOf(await corpusNamed(corpus)).truth)
      : await replay(corpus, cache, values["embedding-cache-dir"]);
    reports.push(report);
  }
  return reports;
};

if (import.meta.main) {
  for (const report of await runWorkItemRescore(process.argv.slice(2))) {
    console.log(JSON.stringify(report, null, 2));
  }
}
