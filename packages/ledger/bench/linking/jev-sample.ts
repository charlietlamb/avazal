import { Effect, Layer } from "effect";
import { budgetedJudge, charsUpperBoundUsd } from "../../src/links/budget";
import type { Group } from "../../src/links/candidates";
import type { CallRecord, Decision } from "../../src/links/cascade";
import { FakeJudgeLive } from "../../src/links/fake-judge";
import {
  JEV_INPUT_USD_PER_MILLION,
  JevJudgeLive,
} from "../../src/links/jev-judge";
import type { LinkJudge } from "../../src/links/judge";
import { LinkPolicyDefault } from "../../src/links/policy";
import { calibration } from "./calibration";
import { type HardRunOptions, hardWorld, runOn } from "./run-hard";
import { ratio, wilson } from "./tally";

const arg = (name: string, fallback: number) => {
  const at = process.argv.indexOf(`--${name}`);
  return at === -1 ? fallback : Number(process.argv[at + 1]);
};

const items = arg("items", 400);
const sample = arg("groups", 300);
const maxCalls = arg("max-calls", 700);
const maxUsd = arg("max-usd", 5);
const out = "bench/linking/results/jev-sample.json";

const world = hardWorld(items);
const groupKey = (d: Pick<Decision, "source" | "kind">) =>
  `${d.source}|${d.kind}`;

const run = (judge: Layer.Layer<LinkJudge>, options: HardRunOptions) =>
  runOn(world, options).pipe(
    Effect.provide(Layer.merge(LinkPolicyDefault, judge))
  );

const quality = (decisions: readonly Decision[]) => {
  const groups = new Map<string, Decision[]>();
  for (const d of decisions) {
    groups.set(groupKey(d), [...(groups.get(groupKey(d)) ?? []), d]);
  }
  let chosen = 0;
  let right = 0;
  let linkable = 0;
  let found = 0;
  for (const list of groups.values()) {
    const truthy = list.some((d) => world.truth.sameItem(d.source, d.target));
    const pick = list.find((d) => d.chosen);
    linkable += Number(truthy);
    chosen += Number(pick !== undefined);
    const ok = pick ? world.truth.sameItem(pick.source, pick.target) : false;
    right += Number(ok);
    found += Number(ok && truthy);
  }
  const scored = (p: (d: Decision) => number | undefined) =>
    decisions.flatMap((d) => {
      const value = p(d);
      return value === undefined
        ? []
        : [{ p: value, label: world.truth.sameItem(d.source, d.target) }];
    });
  const judged = scored((d) => d.judge);
  const at = (t: number) => {
    const kept = judged.filter((row) => row.p >= t);
    const tp = kept.filter((row) => row.label).length;
    return {
      threshold: t,
      precision: ratio(tp, kept.length),
      precisionCi95: wilson(tp, kept.length),
      recall: ratio(tp, judged.filter((row) => row.label).length),
    };
  };
  return {
    groups: groups.size,
    failedGroups: new Set(
      decisions.filter((d) => d.stage === "judge-failed").map(groupKey)
    ).size,
    chosen,
    precision: ratio(right, chosen),
    precisionCi95: wilson(right, chosen),
    recall: ratio(found, linkable),
    recallCi95: wilson(found, linkable),
    judgeAnswers: {
      calibration: calibration(judged),
      thresholds: [0.5, 0.7, 0.8, 0.9].map(at),
    },
    stacked: calibration(
      scored((d) => (d.stage === "judged" ? d.final : undefined))
    ),
  };
};

const quantile = (values: readonly number[], q: number) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
};

const REFUSED = "budget exhausted";

const spend = (all: readonly CallRecord[]) => {
  const calls = all.filter((call) => call.failure !== REFUSED);
  const ok = calls.filter((call) => !call.failure);
  const input = ok.reduce((sum, call) => sum + call.inputTokens, 0);
  const output = ok.reduce((sum, call) => sum + call.outputTokens, 0);
  return {
    calls: calls.length,
    refused: all.length - calls.length,
    failed: calls.length - ok.length,
    failures: [...new Set(calls.flatMap((call) => call.failure ?? []))],
    questions: ok.reduce((sum, call) => sum + call.questions, 0),
    inputTokens: input,
    outputTokens: output,
    inputPerCall: ratio(input, ok.length),
    outputPerCall: ratio(output, ok.length),
    costUsd: ok.reduce((sum, call) => sum + call.costUsd, 0),
    msP50: quantile(
      ok.map((call) => call.ms),
      0.5
    ),
    msP95: quantile(
      ok.map((call) => call.ms),
      0.95
    ),
  };
};

const drift = (single: readonly Decision[], batched: readonly Decision[]) => {
  const answers = new Map(
    single.flatMap((d) =>
      d.judge === undefined ? [] : [[`${groupKey(d)}|${d.target}`, d.judge]]
    )
  );
  const deltas: number[] = [];
  const flips = { "0.5": 0, "0.7": 0, "0.9": 0 };
  for (const d of batched) {
    const alone = answers.get(`${groupKey(d)}|${d.target}`);
    if (alone === undefined || d.judge === undefined) {
      continue;
    }
    deltas.push(Math.abs(alone - d.judge));
    for (const t of [0.5, 0.7, 0.9] as const) {
      flips[`${t}`] += Number(alone >= t !== d.judge >= t);
    }
  }
  return {
    pairs: deltas.length,
    meanAbs: ratio(
      deltas.reduce((sum, delta) => sum + delta, 0),
      deltas.length
    ),
    maxAbs: Math.max(0, ...deltas),
    flips,
  };
};

const program = Effect.gen(function* () {
  const probe = yield* run(FakeJudgeLive, {
    linker: { ablate: { identity: true } },
  });
  const judged = new Set(
    probe.result.decisions
      .filter(
        (d) => d.stage === "judged" && world.truth.splitOf(d.source) === "test"
      )
      .map(groupKey)
  );
  const keys = new Set([...judged].slice(0, sample));
  const only = {
    groupFilter: (group: Group) =>
      keys.has(`${group.source.subject}|${group.kind}`),
  };
  const inSample = (decisions: readonly Decision[]) =>
    decisions.filter((d) => keys.has(groupKey(d)));
  const jev = budgetedJudge({
    maxCalls,
    maxUsd,
    estimateUsd: charsUpperBoundUsd(JEV_INPUT_USD_PER_MILLION),
  }).pipe(
    Layer.provide(process.argv.includes("--dry") ? FakeJudgeLive : JevJudgeLive)
  );
  const live = yield* Effect.gen(function* () {
    const single = yield* runOn(world, {
      linker: { ...only, concurrency: 4 },
    });
    const batched = yield* runOn(world, {
      linker: {
        ...only,
        concurrency: 4,
        groupsPerCall: 4,
        batchMargin: 0,
        ablate: { identity: true },
      },
    });
    return { single, batched };
  }).pipe(Effect.provide(Layer.merge(LinkPolicyDefault, jev)));
  const fake = yield* run(FakeJudgeLive, { linker: only });
  const single = inSample(live.single.result.decisions);
  const batched = inSample(live.batched.result.decisions);
  const identityTruth = (decision: { actor: string; personId: string }) =>
    world.truth.actors.get(decision.actor)?.personId === decision.personId;
  const identity = (list: typeof live.single.result.identity) => {
    const chosen = list.filter((d) => d.chosen);
    const right = chosen.filter(identityTruth).length;
    return {
      cases: new Set(list.map((d) => d.actor)).size,
      chosen: chosen.length,
      precision: ratio(right, chosen.length),
      precisionCi95: wilson(right, chosen.length),
      answers: calibration(
        list
          .filter((d) => !d.failed)
          .map((d) => ({ p: d.p, label: identityTruth(d) }))
      ),
    };
  };
  return {
    items,
    events: world.inputs.length,
    sampledGroups: keys.size,
    caps: { maxCalls, maxUsd },
    model: live.single.result.calls[0]?.model,
    spend: {
      single: spend(
        live.single.result.calls.filter((c) => c.purpose === "link")
      ),
      batched: spend(live.batched.result.calls),
      identity: spend(
        live.single.result.calls.filter((c) => c.purpose === "identity")
      ),
      total: spend([...live.single.result.calls, ...live.batched.result.calls]),
    },
    quality: {
      fake: quality(inSample(fake.result.decisions)),
      single: quality(single),
      batched: quality(batched),
    },
    batchDrift: drift(single, batched),
    identity: {
      fake: identity(fake.result.identity),
      jev: identity(live.single.result.identity),
    },
    calls: [...live.single.result.calls, ...live.batched.result.calls],
  };
});

const report = await Effect.runPromise(program);
await Bun.write(out, `${JSON.stringify(report, null, 1)}\n`);
process.stdout.write(
  `${JSON.stringify({ ...report, calls: report.calls.length }, null, 1)}\n`
);
