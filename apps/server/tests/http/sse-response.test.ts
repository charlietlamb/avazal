import { describe, expect, test } from "bun:test";
import { HttpServerResponse } from "@effect/platform";
import { Effect, Stream } from "effect";
import { type SessionState, sseResponse } from "../../src/http/hint-stream";

const respond = (state: SessionState) =>
  HttpServerResponse.toWeb(
    Effect.runSync(
      sseResponse(Stream.make(": connected\n\n"), Effect.succeed(state))
    )
  );

describe("sseResponse", () => {
  test("opens the stream for a valid session", async () => {
    const response = respond("valid");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/event-stream");
    expect(await response.text()).toBe(": connected\n\n");
  });

  test("refuses an expired session with 401 so the client signs in again", async () => {
    const response = respond("invalid");
    expect(response.status).toBe(401);
    expect(response.headers.get("retry-after")).toBeNull();
    expect(await response.json()).toEqual({ error: "Session expired" });
  });

  test("refuses a failed session lookup with 503 and Retry-After", () => {
    const response = respond("unavailable");
    expect(response.status).toBe(503);
    expect(response.headers.get("retry-after")).toBe("5");
  });
});
