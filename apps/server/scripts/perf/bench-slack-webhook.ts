import { signBody } from "@avazal/crypto/webhooks/slack-v0";
import { Effect } from "effect";
import { makeFetch } from "../../src/app";
import { ChatApiHarness } from "../../tests/chat/chat-read-harness";
import {
  API_ORIGIN,
  TEST_SLACK_SIGNING_SECRET,
} from "../../tests/worker/worker-harness";

const SIZES_MIB = [1, 4, 16];
const MIB = 1024 * 1024;

const signedRequest = (rawBody: string) => {
  const timestamp = String(Math.floor(Date.now() / 1000));
  return new Request(`${API_ORIGIN}/webhooks/slack/events`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-slack-request-timestamp": timestamp,
      "x-slack-signature": signBody(
        TEST_SLACK_SIGNING_SECRET,
        timestamp,
        rawBody
      ),
    },
    body: rawBody,
  });
};

const oversized = (mib: number) =>
  JSON.stringify({
    type: "event_callback",
    team_id: "T0BENCH",
    event_id: `Ev0BENCH${mib}`,
    event: { type: "message", text: "x".repeat(mib * MIB) },
  });

const bench = Effect.gen(function* () {
  const fetch = yield* makeFetch;
  const lines: string[] = [];
  for (const mib of SIZES_MIB) {
    Bun.gc(true);
    let peak = process.memoryUsage().rss;
    const sampler = setInterval(() => {
      peak = Math.max(peak, process.memoryUsage().rss);
    }, 5);
    const began = performance.now();
    const response = yield* Effect.promise(async () =>
      fetch(signedRequest(oversized(mib)))
    );
    yield* Effect.promise(() => response.text());
    const elapsed = performance.now() - began;
    clearInterval(sampler);
    lines.push(
      `${`${mib} MiB`.padEnd(8)} status ${response.status}  ${elapsed.toFixed(0).padStart(5)}ms  peak rss ${(peak / MIB).toFixed(0).padStart(5)} MiB`
    );
  }
  return lines;
}).pipe(Effect.provide(ChatApiHarness), Effect.scoped);

for (const line of await Effect.runPromise(bench)) {
  console.log(line);
}
process.exit(0);
