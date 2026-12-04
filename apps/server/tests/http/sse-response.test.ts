import { describe, expect, test } from "bun:test";
import { HttpServerResponse } from "@effect/platform";
import { Chunk, Effect, Stream } from "effect";
import {
  liveStream,
  type SessionState,
  sseResponse,
} from "../../src/http/hint-stream";
import { withRetryAfter } from "../../src/http/retry-after";

const respond = (state: SessionState) =>
  withRetryAfter(() =>
    Promise.resolve(
      HttpServerResponse.toWeb(
        Effect.runSync(
          sseResponse(Stream.make(": connected\n\n"), Effect.succeed(state))
        )
      )
    )
  )(new Request("http://localhost/v1/chat/events"));

describe("sseResponse", () => {
  test("opens the stream for a valid session", async () => {
    const response = await respond("valid");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/event-stream");
    expect(await response.text()).toBe(": connected\n\n");
  });

  test("refuses an expired session with 401 so the client signs in again", async () => {
    const response = await respond("invalid");
    expect(response.status).toBe(401);
    expect(response.headers.get("retry-after")).toBeNull();
    expect(await response.json()).toEqual({ error: "Session expired" });
  });

  test("refuses a failed session lookup with 503 and Retry-After", async () => {
    const response = await respond("unavailable");
    expect(response.status).toBe(503);
    expect(response.headers.get("retry-after")).toBe("5");
  });
});

test.each([
  ["valid", ["data: first\n\n", "data: second\n\n"]],
  ["unavailable", ["data: first\n\n", "data: second\n\n"]],
  ["invalid", []],
] as const)("an open %s session emits only permitted frames", async (state, expected) => {
  const lines = await Effect.runPromise(
    liveStream(
      Stream.make("data: first", "data: second"),
      Effect.succeed(state)
    ).pipe(
      Stream.filter((line) => line.startsWith("data:")),
      Stream.runCollect
    )
  );
  expect(Chunk.toReadonlyArray(lines)).toEqual(expected);
});
