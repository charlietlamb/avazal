import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  appendFileSync,
  existsSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname } from "node:path";
import { Effect, Layer } from "effect";
import { budgetedJudge, charsUpperBoundUsd } from "../../src/links/budget";
import { FakeJudgeLive } from "../../src/links/fake-judge";
import {
  JEV_INPUT_USD_PER_MILLION,
  JevJudgeLive,
} from "../../src/links/jev-judge";
import { defaultPolicy, LinkPolicy } from "../../src/links/policy";
import { fitStacker, stackOf } from "../../src/links/scorer";
import { calibration } from "./calibration";
import { classReport } from "./classes";
import { corpusNamed, JEV_CACHE, refuseLiveJudge, runOutputs } from "./corpora";
import { worldOf } from "./corpus";
import { fitOnDev } from "./fit";
import {
  type Bars,
  type Point,
  scoreBar,
  scoreVerdict,
  twoKeyBars,
  twoKeyVerdict,
} from "./gates";
import { cacheSpend, diskCachedJudge } from "./jev-disk";
import { LocalEmbedderLive } from "./local-embedder";
import { appendPrivate, ensurePrivateDir, writePrivate } from "./private-files";
import { runOn } from "./run-hard";
import { variantNamed } from "./variants";

const arg = (name: string, fallback: string) => {
  const at = process.argv.indexOf(`--${name}`);
  return at === -1 ? fallback : (process.argv[at + 1] ?? fallback);
};

const corpusName = arg("corpus", "hard");
const variantName = arg("variant", "baseline");
const judgeName = arg("judge", "fake");
const maxUsd = Number(arg("max-usd", "2"));
const freezePath = arg("freeze", "");
const frozenPath = arg("frozen", "");
const TOTAL_CAP_USD = 25;

refuseLiveJudge(corpusName, judgeName);
const outputs = runOutputs(corpusName, freezePath);
if (outputs.private) {
  ensurePrivateDir(outputs.dir);
}

const write = (path: string, text: string) =>
  outputs.private
    ? writePrivate(dirname(path), basename(path), text)
    : writeFileSync(path, text);

const append = (path: string, line: string) =>
  outputs.private
    ? appendPrivate(dirname(path), basename(path), line)
    : appendFileSync(path, line);

const totalSpend = () => {
  const shared = cacheSpend(JEV_CACHE);
  if (!outputs.private) {
    return shared;
  }
  const own = cacheSpend(
    outputs.dir,
    (name) => name === basename(outputs.judgeCache)
  );
  return { usd: shared.usd + own.usd, calls: shared.calls + own.calls };
};

const spent = totalSpend();
if (judgeName === "jev" && spent.usd + maxUsd > TOTAL_CAP_USD) {
  throw new Error(`Jev cap: spent ${spent.usd} + ${maxUsd} > ${TOTAL_CAP_USD}`);
}

interface Frozen {
  readonly classes: Record<
    string,
    { readonly score?: number; readonly twoKey?: Bars }
  >;
  readonly variant: string;
}

const frozen: Frozen | undefined =
  frozenPath && existsSync(frozenPath)
    ? JSON.parse(readFileSync(frozenPath, "utf8"))
    : undefined;
if (frozen && frozen.variant !== variantName) {
  throw new Error(`frozen config is for ${frozen.variant}, not ${variantName}`);
}

const sha256 = (text: string) =>
  createHash("sha256").update(text).digest("hex");

const platt = (dev: readonly Point[]) => {
  const weights = fitStacker(
    dev.map(({ p, ok }) => ({ feature: p, judge: 0.5, label: ok }))
  );
  return (p: number) => stackOf(weights, p, 0.5);
};

const variant = variantNamed(variantName);
const judge =
  judgeName === "jev"
    ? diskCachedJudge(outputs.judgeCache, (line) =>
        append(outputs.judgeCache, line)
      ).pipe(
        Layer.provide(
          budgetedJudge({
            maxCalls: 200_000,
            maxUsd,
            estimateUsd: charsUpperBoundUsd(JEV_INPUT_USD_PER_MILLION),
          })
        ),
        Layer.provide(JevJudgeLive)
      )
    : FakeJudgeLive;
const policy = Layer.succeed(LinkPolicy, {
  ...defaultPolicy,
  ...variant.policy,
});

const embedder = variant.semantic ? LocalEmbedderLive() : Layer.empty;

const program = Effect.gen(function* () {
  const corpus = yield* Effect.promise(() => corpusNamed(corpusName));
  refuseLiveJudge(corpusName, judgeName, corpus.name);
  const world = worldOf(corpus);
  const linker = {
    ...variant.linker,
    ablate: { ...variant.linker.ablate, identity: true },
  };
  const fitted = variant.fit ? yield* fitOnDev(world, { linker }) : undefined;
  const { result, ms } = yield* runOn(world, {
    linker: { ...linker, ...fitted },
  });
  const dev = classReport(result, world.inputs, world.truth, "dev");
  const test = classReport(result, world.inputs, world.truth, "test");
  const chosen = Object.fromEntries(
    Object.entries(dev.classes).map(([name, c]) => [
      name,
      { score: scoreBar(c.points), twoKey: twoKeyBars(c.keyPoints) },
    ])
  );
  const bars = frozen?.classes ?? chosen;
  return {
    corpus: outputs.private ? corpus.name : corpusName,
    variant: variantName,
    judge: result.calls[0]?.model ?? judgeName,
    events: world.inputs.length,
    barsFrom: frozen ? frozenPath : "dev",
    bars,
    latency: {
      linkerMs: Math.round(ms),
      embedMs: Math.round(result.embedMs),
      linkerMsPer1kEvents: Math.round((ms * 1000) / world.inputs.length),
      unembeddedDecisions: result.alarms.unembedded,
      failedCalls: result.usage.link.failed,
      failures: Object.fromEntries(
        Map.groupBy(
          result.calls.filter((call) => call.failure),
          (call) => call.failure?.slice(0, 120)
        )
          .entries()
          .map(([reason, calls]) => [reason, calls.length])
      ),
    },
    gates: Object.fromEntries(
      Object.entries(test.classes).map(([name, c]) => [
        name,
        scoreVerdict(bars[name]?.score, c.points),
      ])
    ),
    twoKeyGates: Object.fromEntries(
      Object.entries(test.classes).map(([name, c]) => [
        name,
        twoKeyVerdict(bars[name]?.twoKey, c.keyPoints),
      ])
    ),
    plattEce: Object.fromEntries(
      Object.entries(test.classes).map(([name, c]) => {
        const calibrate = platt(dev.classes[name]?.calibrated ?? []);
        return [
          name,
          calibration(
            c.calibrated.map(({ p, ok }) => ({ p: calibrate(p), label: ok }))
          ).ece,
        ];
      })
    ),
    dev,
    test,
  };
});

const out = await Effect.runPromise(
  program.pipe(Effect.provide(Layer.mergeAll(policy, judge, embedder)))
);
const hidden = new Set(["points", "keyPoints", "calibrated"]);
const resultPath = `${outputs.dir}/accuracy-${out.corpus}-${variantName}-${judgeName === "jev" ? out.judge : judgeName}.json`;
const resultText = `${JSON.stringify(out, (key, value) => (hidden.has(key) ? undefined : value), 1)}\n`;
write(resultPath, resultText);
if (frozen) {
  append(
    outputs.gatedLog,
    `${JSON.stringify({
      at: new Date().toISOString(),
      head: execFileSync("git", ["rev-parse", "HEAD"], {
        encoding: "utf8",
      }).trim(),
      corpus: out.corpus,
      split: "test",
      variant: variantName,
      judge: out.judge,
      configSha256: sha256(readFileSync(frozenPath, "utf8")),
      result: resultPath,
      resultSha256: sha256(resultText),
      freshCalls:
        out.test.cost.split?.freshCalls ?? out.test.cost.corpus.freshCalls,
      failedCalls: out.latency.failedCalls,
    })}\n`
  );
}
if (outputs.freeze !== undefined) {
  write(
    outputs.freeze,
    `${JSON.stringify({ variant: variantName, judge: out.judge, classes: out.bars }, null, 1)}\n`
  );
}
if (outputs.spend !== undefined) {
  writeFileSync(
    outputs.spend,
    `${JSON.stringify({ capUsd: TOTAL_CAP_USD, ...cacheSpend(JEV_CACHE) }, null, 1)}\n`
  );
}
const shown = (
  gate: { n: number; correct: number; lower: number; passes: boolean } | null
) =>
  gate
    ? `${gate.passes ? "PASS" : "fail"} ${gate.correct}/${gate.n} lo=${gate.lower}`
    : "-";
console.table(
  Object.entries(out.test.classes).map(([name, c]) => ({
    class: name,
    n: c.suggested,
    precision: c.precision,
    recall: c.links.recall,
    endpoints: c.links.endpointRecall,
    shortlist: c.links.shortlistRecall,
    paraRecall: c.paraphrase.recall,
    paraShortlist: c.paraphrase.shortlistRecall,
    ece: c.calibration.ece,
    plattEce: out.plattEce[name],
    gate: shown(out.gates[name] ?? null),
    twoKey: shown(out.twoKeyGates[name] ?? null),
  }))
);
console.log(
  JSON.stringify({
    cost: out.test.cost,
    latency: out.latency,
    jevSpentTotal: totalSpend(),
  })
);
