import { writeFileSync } from "node:fs";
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
import { classReport, type Point, verdict } from "./classes";
import { corpusNamed } from "./corpora";
import { worldOf } from "./corpus";
import { fitOnDev } from "./fit";
import { cacheSpend, diskCachedJudge } from "./jev-disk";
import { LocalEmbedderLive } from "./local-embedder";
import { runOn } from "./run-hard";
import type { Split } from "./truth";
import { variantNamed } from "./variants";

const arg = (name: string, fallback: string) => {
  const at = process.argv.indexOf(`--${name}`);
  return at === -1 ? fallback : (process.argv[at + 1] ?? fallback);
};

const corpusName = arg("corpus", "hard");
const variantName = arg("variant", "baseline");
const judgeName = arg("judge", "fake");
const maxUsd = Number(arg("max-usd", "2"));
const TOTAL_CAP_USD = 25;
const cacheDir = "bench/linking/.jev-cache";

const spent = cacheSpend(cacheDir);
if (judgeName === "jev" && spent.usd + maxUsd > TOTAL_CAP_USD) {
  throw new Error(`Jev cap: spent ${spent.usd} + ${maxUsd} > ${TOTAL_CAP_USD}`);
}

const platt = (dev: readonly Point[]) => {
  const weights = fitStacker(
    dev.map(({ p, ok }) => ({ feature: p, judge: 0.5, label: ok }))
  );
  return (p: number) => stackOf(weights, p, 0.5);
};

const variant = variantNamed(variantName);
const judge =
  judgeName === "jev"
    ? diskCachedJudge(`${cacheDir}/${corpusName}.jsonl`).pipe(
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
  const started = performance.now();
  const corpus = yield* Effect.promise(() => corpusNamed(corpusName));
  const world = worldOf(corpus);
  const built = performance.now();
  const linker = {
    ...variant.linker,
    ablate: { ...variant.linker.ablate, identity: true },
  };
  const fitted = variant.fit ? yield* fitOnDev(world, { linker }) : undefined;
  const { result, ms } = yield* runOn(world, {
    linker: { ...linker, ...fitted },
  });
  const report = (split: Split) =>
    classReport(result, world.inputs, world.truth, split);
  const dev = report("dev");
  const test = report("test");
  return {
    corpus: corpusName,
    variant: variantName,
    judge: result.calls[0]?.model ?? judgeName,
    events: world.inputs.length,
    buildMs: Math.round(built - started),
    linkerMs: Math.round(ms),
    fitted: fitted ? { devRows: fitted.devRows } : undefined,
    gates: Object.fromEntries(
      Object.entries(test.classes).map(([name, c]) => [
        name,
        verdict(dev.classes[name]?.gate ?? [], c.gate),
      ])
    ),
    twoKeyGates: Object.fromEntries(
      Object.entries(test.classes).map(([name, c]) => [
        name,
        verdict(dev.classes[name]?.twoKey ?? [], c.twoKey),
      ])
    ),
    plattEce: Object.fromEntries(
      Object.entries(test.classes).map(([name, c]) => {
        const calibrate = platt(dev.classes[name]?.points ?? []);
        return [
          name,
          calibration(
            c.points.map(({ p, ok }) => ({ p: calibrate(p), label: ok }))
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
writeFileSync(
  `bench/linking/results/accuracy-${corpusName}-${variantName}-${judgeName === "jev" ? out.judge : judgeName}.json`,
  `${JSON.stringify(out, (key, value) => (key === "points" ? undefined : value), 1)}\n`
);
console.table(
  Object.entries(out.test.classes).map(([name, c]) => {
    const shown = (gate: ReturnType<typeof verdict>) =>
      gate
        ? `${gate.passes ? "PASS" : "fail"} @${gate.bar} ${gate.correct}/${gate.n} lo=${gate.lower}`
        : "-";
    return {
      class: name,
      n: c.suggested,
      precision: c.precision,
      recall: c.links.recall,
      inferredRecall: c.links.inferredRecall,
      shortlist: c.links.shortlistRecall,
      paraRecall: c.paraphrase.recall,
      paraShortlist: c.paraphrase.shortlistRecall,
      ece: c.calibration.ece,
      plattEce: out.plattEce[name],
      gate: shown(out.gates[name] ?? null),
      twoKey: shown(out.twoKeyGates[name] ?? null),
    };
  })
);
console.log(
  JSON.stringify({
    cost: out.test.cost,
    linkerMs: out.linkerMs,
    jevSpentTotal: cacheSpend(cacheDir),
  })
);
