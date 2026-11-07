import { ReadyMessagesNoop } from "@avazal/mail/ports/ready-messages";
import { Config, Effect } from "effect";
import { quantile } from "../evals/classify-scorecard";
import {
  classifyAndDraft,
  deliverReply,
  seedKnownThread,
} from "../tests/drafts/draft-seed";
import { model, pipelineHarness } from "../tests/pipeline/pipeline-harness";
import {
  grantCalendar,
  meetingRequest,
} from "../tests/scheduling/scheduling-seed";

const FIXTURES = {
  plain: "Can you send over the signed term sheet by Friday?",
  scheduling:
    "Could we find 30 minutes next week for a call? Tuesday is out for me.",
} as const;

type Fixture = keyof typeof FIXTURES;

const draftOnce = (fixture: Fixture, run: number) =>
  Effect.gen(function* () {
    const slug = `bench-${fixture}-${run}`;
    const seeded = yield* seedKnownThread(slug);
    yield* grantCalendar(seeded);
    yield* deliverReply(seeded, `${slug}-m2`, FIXTURES[fixture]);
    if (fixture === "scheduling") {
      model.scriptMeeting({ _tag: "Object", value: meetingRequest() });
    }
    const started = performance.now();
    const { results } = yield* classifyAndDraft(
      seeded.accountId,
      `mmsg_${slug}-m2`
    );
    if (!results.includes("ready")) {
      return yield* Effect.dieMessage(`${fixture} draft was not ready`);
    }
    return performance.now() - started;
  });

const bench = Effect.gen(function* () {
  const runs = yield* Config.integer("BENCH_RUNS").pipe(Config.withDefault(10));
  yield* draftOnce("plain", -1);
  for (const fixture of Object.keys(FIXTURES) as Fixture[]) {
    const times: number[] = [];
    for (let run = 0; run < runs; run++) {
      times.push(yield* draftOnce(fixture, run));
    }
    yield* Effect.log(
      `bench:draft ${JSON.stringify({
        fixture,
        runs,
        p50: Math.round(quantile(times, 0.5)),
        p95: Math.round(quantile(times, 0.95)),
      })}`
    );
  }
});

await Effect.runPromise(
  bench.pipe(Effect.provide(pipelineHarness(ReadyMessagesNoop)))
);
