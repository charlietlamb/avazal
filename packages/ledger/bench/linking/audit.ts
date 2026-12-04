import { Effect, Layer } from "effect";
import { fakeAnswers } from "../../src/links/fake-judge";
import { JudgeError, LinkJudge } from "../../src/links/judge";
import { cachedJudge } from "../../src/links/judge-cache";
import { type LinkPolicy, LinkPolicyDefault } from "../../src/links/policy";
import { currentView, type LogRow } from "../../src/links/revise";
import {
  appendRun,
  decoyLeaks,
  fullMembership,
  idDrift,
  inferredLive,
  largeMargins,
  paged,
  unclustered,
  undecodable,
} from "./probes";
import { hardWorld, runOn } from "./run-hard";

const items = Number(process.argv[2] ?? 400);
const pageSize = Number(process.argv[3] ?? 500);

const jevShaped = Layer.succeed(
  LinkJudge,
  LinkJudge.of({
    model: "jev-1.13.0",
    decide: (state, questions) =>
      Effect.succeed({
        answers: fakeAnswers(
          state,
          questions.map((q) => q.name)
        ),
        model: "jev-1.13.0",
        usage: { inputTokens: 0, outputTokens: 0 },
        costUsd: 0,
        ms: 0,
      }),
  })
);

const failing = Layer.succeed(
  LinkJudge,
  LinkJudge.of({
    model: "jev-1.13.0",
    decide: () => Effect.fail(new JudgeError({ reason: "jev 503" })),
  })
);

const world = hardWorld(items);
const withJudge = <A, E>(
  effect: Effect.Effect<A, E, LinkJudge | LinkPolicy>,
  judge: Layer.Layer<LinkJudge>
) =>
  Effect.runPromise(
    effect.pipe(Effect.provide(Layer.merge(LinkPolicyDefault, judge)))
  );

const full = await withJudge(runOn(world), jevShaped);
const all = full.graph();
const log: LogRow[] = [];
appendRun(log, full.result);
const live = inferredLive(log);
const outage = await withJudge(
  runOn(world, { linker: { prior: currentView(log) } }),
  failing
);
const duringOutage = appendRun(log, outage.result);
const recovered = await withJudge(
  runOn(world, { linker: { prior: currentView(log) } }),
  jevShaped
);
const afterRecovery = appendRun(log, recovered.result);
const pages = await withJudge(paged(world, pageSize), jevShaped);
const cachedPages = await withJudge(
  paged(world, pageSize),
  cachedJudge.pipe(Layer.provide(jevShaped))
);

const methods = Object.fromEntries(
  Object.entries(all.sameWorkByMethod).filter(
    ([key]) =>
      key.includes("/branch") ||
      key.includes("/mentions") ||
      key.includes("context")
  )
);

process.stdout.write(
  `${JSON.stringify(
    {
      events: world.inputs.length,
      rows: full.result.rows.length,
      undecodable: undecodable(full.result),
      unclustered: unclustered(full.result),
      decoyLeaks: decoyLeaks(world, full.result),
      judgedAtLargeMargin: largeMargins(full.result),
      methods,
      outage: {
        inferredLive: live,
        calls: outage.result.usage.calls,
        failed: outage.result.usage.failed,
        retracted: duringOutage.filter((a) => a.op === "retract").length,
        reassertedAfterRecovery: afterRecovery.filter(
          (a) => a.op === "assert" && a.tier === "inferred"
        ).length,
      },
      paging: {
        pageSize,
        identityCalls: {
          full: full.result.usage.identity.calls,
          paged: pages.identityCalls,
          pagedWithCache: cachedPages.identityCalls,
        },
        linkCalls: {
          full: full.result.usage.link.calls,
          paged: pages.linkCalls,
          pagedWithCache: cachedPages.linkCalls,
        },
        drift: idDrift(fullMembership(full.result), pages.membership),
        subjectsInSeveralWorkItems: pages.multiplyAsserted,
      },
    },
    null,
    1
  )}\n`
);
