import { ReadyMessagesNoop } from "@avazal/mail/ready-messages";
import { Effect } from "effect";
import {
  classifyAndDraft,
  deliverReply,
  seedKnownThread,
} from "../tests/draft-seed";
import { model, pipelineHarness } from "../tests/pipeline-harness";
import { grantCalendar, meetingRequest } from "../tests/scheduling-seed";

const RUNS = Number(process.env.BENCH_RUNS ?? "10");

const FIXTURES = {
  plain: "Can you send over the signed term sheet by Friday?",
  scheduling:
    "Could we find 30 minutes next week for a call? Tuesday is out for me.",
} as const;

type Fixture = keyof typeof FIXTURES;

const scripted = model as { scriptMeeting?: (...outputs: unknown[]) => void };

const percentile = (values: readonly number[], fraction: number) => {
  const sorted = [...values].sort((left, right) => left - right);
  return (
    sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * fraction))] ??
    0
  );
};

const draftOnce = (fixture: Fixture, run: number) =>
  Effect.gen(function* () {
    const slug = `bench-${fixture}-${run}`;
    const seeded = yield* seedKnownThread(slug);
    yield* grantCalendar(seeded);
    yield* deliverReply(seeded, `${slug}-m2`, FIXTURES[fixture]);
    if (fixture === "scheduling") {
      scripted.scriptMeeting?.({ _tag: "Object", value: meetingRequest() });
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
  yield* draftOnce("plain", -1);
  for (const fixture of Object.keys(FIXTURES) as Fixture[]) {
    const times: number[] = [];
    for (let run = 0; run < RUNS; run++) {
      times.push(yield* draftOnce(fixture, run));
    }
    yield* Effect.log(
      `bench:draft ${JSON.stringify({
        fixture,
        runs: RUNS,
        p50: Math.round(percentile(times, 0.5)),
        p95: Math.round(percentile(times, 0.95)),
      })}`
    );
  }
});

await Effect.runPromise(
  bench.pipe(Effect.provide(pipelineHarness(ReadyMessagesNoop)))
);
