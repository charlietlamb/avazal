import { percentile } from "@avazal/testing/percentile";
import { Effect } from "effect";
import { ChatApiHarness } from "../../tests/chat/chat-read-harness";
import { connectSlack, SLACK } from "../../tests/chat/chat-write-harness";

const WARMUP = Number(process.env.BENCH_WARMUP ?? 20);
const RUNS = Number(process.env.BENCH_RUNS ?? 100);
const SPACING = "250 millis";

const content = (text: string) => ({
  blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text }] }],
});

const summary = (name: string, timings: readonly number[]) =>
  `${name.padEnd(22)} p50 ${percentile(timings, 0.5).toFixed(1).padStart(6)}ms  p95 ${percentile(timings, 0.95).toFixed(1).padStart(6)}ms  max ${percentile(timings, 1).toFixed(1).padStart(6)}ms`;

const bench = Effect.gen(function* () {
  const { call, conversationOf, memberId } = yield* connectSlack("bench-send");
  const general = conversationOf(SLACK.general);
  let sequence = 0;

  const timed = (
    path: string,
    init: () => Parameters<typeof call>[1],
    expected: number
  ) =>
    Effect.gen(function* () {
      yield* Effect.sleep(SPACING);
      const began = performance.now();
      const response = yield* call(path, init());
      if (response.status !== expected) {
        return yield* Effect.dieMessage(
          `${path} responded ${response.status} ${JSON.stringify(response.body)}`
        );
      }
      return performance.now() - began;
    });

  const scenarios = {
    "GET workspaces": timed("/v1/chat/workspaces", () => ({}), 200),
    "POST send": timed(
      `/v1/chat/conversations/${general}/messages`,
      () => ({
        method: "POST",
        body: JSON.stringify({ content: content(`send ${sequence++}`) }),
      }),
      201
    ),
    "POST sent (record)": timed(
      `/v1/chat/conversations/${general}/messages/sent`,
      () => {
        const ts = `${(Date.now() / 1000).toFixed(0)}.${String(sequence++).padStart(6, "0")}`;
        return {
          method: "POST",
          body: JSON.stringify({
            message: {
              type: "message",
              ts,
              user: memberId,
              text: "recorded",
              blocks: [],
            },
          }),
        };
      },
      201
    ),
  };

  const lines: string[] = [];
  for (const [name, once] of Object.entries(scenarios)) {
    yield* Effect.repeatN(once, WARMUP - 1);
    lines.push(summary(name, yield* Effect.replicateEffect(once, RUNS)));
  }
  return lines;
}).pipe(Effect.provide(ChatApiHarness), Effect.scoped);

for (const line of await Effect.runPromise(bench)) {
  console.log(line);
}
process.exit(0);
