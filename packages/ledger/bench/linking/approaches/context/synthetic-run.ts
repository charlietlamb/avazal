import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Effect, ManagedRuntime } from "effect";
import {
  appendReceipt,
  approachCapUsd,
  arenaJudge,
  cacheFile,
  jevMode,
  spendOf,
} from "../../arena/jev";
import { variants } from "./index";
import type { Mode } from "./shortlist";
import { syntheticFixtures } from "./synthetic-fixture";
import { syntheticTrial } from "./synthetic-trial";

const digest = (text: string) =>
  createHash("sha256").update(text).digest("hex");

export const runSynthetic = async (
  trials: Parameters<typeof syntheticTrial>[0],
  { dry, outputRoot }: { readonly dry: boolean; readonly outputRoot: string }
) => {
  if (trials.length < 150) {
    throw new Error("Expected at least 150 synthetic dev chains");
  }
  const mode = await Effect.runPromise(jevMode(dry));
  if (mode === "cache") {
    throw new Error("Synthetic repeats require TYPESAFE_API_KEY or --dry");
  }
  const slug = "context";
  const file = cacheFile(slug);
  const initial = spendOf(file);
  const datasetSha256 = digest(
    JSON.stringify(
      trials.map(({ view, ...trial }) => ({
        ...trial,
        events: view.events,
        links: view.links(),
        work: view.workItems(),
      }))
    )
  );
  const head = execFileSync("git", ["rev-parse", "HEAD"], {
    encoding: "utf8",
  }).trim();
  const results = join(
    outputRoot,
    `synthetic-context-${mode}-${datasetSha256.slice(0, 12)}`
  );
  mkdirSync(results, { recursive: true });
  const runtime = ManagedRuntime.make(arenaJudge(mode, slug));
  try {
    for (const repeat of [1, 2, 3]) {
      for (const variant of Object.keys(variants) as Mode[]) {
        const path = `${results}/${repeat}-${variant}.json`;
        if (existsSync(path)) {
          throw new Error(`Refusing to overwrite ${path}`);
        }
        const before = spendOf(file);
        const result = await runtime.runPromise(
          syntheticTrial(trials, variant, repeat, dry)
        );
        const after = spendOf(file);
        const body = `${JSON.stringify(result)}\n`;
        writeFileSync(path, body);
        const cached = result.rows.reduce((sum, row) => sum + row.cached, 0);
        const receipt = {
          at: new Date().toISOString(),
          corpus: result.corpus,
          datasetSha256,
          split: result.split,
          approach: slug,
          variant,
          repeat,
          mode,
          head,
          result: path,
          resultSha256: digest(body),
          focals: trials.length,
          failed: 0,
          cached,
          jevCalls: dry
            ? 0
            : result.rows.reduce((sum, row) => sum + row.calls, 0),
          spend: {
            capUsd: approachCapUsd(slug),
            approachUsd: after.usd,
            freshUsd: after.usd - before.usd,
            freshCalls: after.calls - before.calls,
          },
        };
        if (!dry) {
          await Effect.runPromise(appendReceipt(receipt));
        }
        if (import.meta.main) {
          process.stdout.write(`${JSON.stringify(receipt)}\n`);
        }
      }
    }
  } finally {
    await runtime.dispose();
  }
  const final = spendOf(file);
  return { datasetSha256, mode, before: initial, after: final, results };
};

if (import.meta.main) {
  const outcome = await runSynthetic(syntheticFixtures, {
    dry: process.argv.includes("--dry"),
    outputRoot: "../../.hoplite/artifacts",
  });
  process.stdout.write(`${JSON.stringify(outcome)}\n`);
}
