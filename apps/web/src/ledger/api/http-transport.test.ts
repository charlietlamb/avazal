import { afterEach, describe, expect, test } from "bun:test";
import { toAppError } from "@/errors/app-error";
import { shouldRetryQuery } from "@/errors/error-policy";
import { httpTransport } from "@/ledger/api/http-transport";

const realFetch = globalThis.fetch;

const respond = (body: string, status: number, type = "application/json") => {
  globalThis.fetch = (() =>
    Promise.resolve(
      new Response(body, { status, headers: { "content-type": type } })
    )) as unknown as typeof fetch;
};

const failure = (call: Promise<unknown>) =>
  call.then(
    () => {
      throw new Error("expected a failure");
    },
    (error: unknown) => toAppError(error)
  );

const call = () =>
  httpTransport<{ "events.get": { input: { id: string }; output: unknown } }>(
    "/api/ledger"
  )("events.get", { id: "evt_x" });

afterEach(() => {
  globalThis.fetch = realFetch;
});

describe("httpTransport", () => {
  test("a bad id fails at once instead of retrying", async () => {
    respond('{"_tag":"HttpApiDecodeError","message":"Expected evt_"}', 400);
    const error = await failure(call());
    expect(error._tag).toBe("BadRequest");
    expect(shouldRetryQuery(0, error)).toBe(false);
  });

  test("a missing record reads as not found", async () => {
    respond('{"_tag":"NotFound","message":"No such event"}', 404);
    expect((await failure(call()))._tag).toBe("NotFound");
  });

  test("a signed-out session reads as unauthorized", async () => {
    respond('{"_tag":"KeyRequired","hint":"Sign in"}', 401);
    expect((await failure(call()))._tag).toBe("Unauthorized");
  });

  test("non-JSON failures keep their status", async () => {
    respond("<html>Bad gateway</html>", 502, "text/html");
    expect((await failure(call()))._tag).toBe("ServerUnreachable");
    respond("Cross-site request refused", 403, "text/plain");
    expect((await failure(call()))._tag).toBe("Forbidden");
  });
});
