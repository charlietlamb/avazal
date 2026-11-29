import { expect, test } from "bun:test";
import { HttpClient, HttpClientResponse } from "@effect/platform";
import { Chunk, Effect, Option, Redacted, Stream } from "effect";
import { capy } from "../src/harness/capy/capy";

const STREAM = `event: status
data: {"threadId":"jam_01","status":"working"}

id: 01J2
event: transcript
data: {"id":"01J2","source":"assistant","callId":"toolu_B","text":"Done.","createdAt":"x"}

event: status
data: {"threadId":"jam_01","status":"idle"}

event: done
data: {}

`;

const THREAD = {
  id: "jam_01",
  projectId: "project_1",
  authorId: "user_1",
  status: "idle",
  lastModelId: "claude-opus-5-5",
  usage: {
    llmCredits: 0.008,
    imageCredits: 0,
    vmCredits: 0.004,
    totalCredits: 0.012,
  },
  ask: null,
};

const vendor = HttpClient.make((request) =>
  Effect.succeed(
    HttpClientResponse.fromWeb(
      request,
      request.url.endsWith("/stream")
        ? new Response(STREAM, {
            headers: { "content-type": "text/event-stream" },
          })
        : Response.json(THREAD)
    )
  )
);

test("a Capy run reports the thread's model and cost once it stops", async () => {
  const events = await Effect.gen(function* () {
    const client = yield* capy.http(Effect.succeed(Redacted.make("capy_test")));
    return yield* Stream.runCollect(client.events("jam_01", Option.none()));
  }).pipe(
    Effect.provideService(HttpClient.HttpClient, vendor),
    Effect.runPromise
  );
  const usage = Chunk.toArray(events).flatMap(({ event }) =>
    event?._tag === "Usage" ? [event] : []
  );
  expect(usage).toEqual([
    { _tag: "Usage", model: "claude-opus-5-5", costUsd: 0.012 },
  ]);
});
