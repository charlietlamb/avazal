import { afterEach, describe, expect, test } from "bun:test";
import { httpTransport } from "@/ledger/api/http-transport";
import {
  isPermanent,
  isUnavailable,
  LedgerError,
} from "@/ledger/api/ledger-error";

const realFetch = globalThis.fetch;

const respond = (body: string, status: number, type = "application/json") => {
  globalThis.fetch = (() =>
    Promise.resolve(
      new Response(body, {
        status,
        headers: { "content-type": type, "x-trace-id": "trace_1" },
      })
    )) as unknown as typeof fetch;
};

const failure = (call: Promise<unknown>) =>
  call.then(
    () => {
      throw new Error("expected a failure");
    },
    (error: unknown) => error as LedgerError
  );

const call = () =>
  httpTransport<{ "events.get": { input: { id: string }; output: unknown } }>(
    "/api/ledger"
  )("events.get", { id: "evt_x" });

afterEach(() => {
  globalThis.fetch = realFetch;
});

describe("httpTransport", () => {
  test("a bad id keeps its status, body and trace", async () => {
    respond('{"_tag":"HttpApiDecodeError","message":"Expected evt_"}', 400);
    const error = await failure(call());
    expect(error).toBeInstanceOf(LedgerError);
    expect(error.status).toBe(400);
    expect(error.body).toEqual({
      _tag: "HttpApiDecodeError",
      message: "Expected evt_",
    });
    expect(error.traceId).toBe("trace_1");
    expect(isUnavailable(error)).toBe(true);
  });

  test("non-JSON failures keep their status", async () => {
    respond("<html>Bad gateway</html>", 502, "text/html");
    const gateway = await failure(call());
    expect(gateway.status).toBe(502);
    expect(gateway.body).toBeNull();
    expect(isUnavailable(gateway)).toBe(false);
    respond("Cross-site request refused", 403, "text/plain");
    expect(isUnavailable(await failure(call()))).toBe(true);
  });

  test("sessions, rate limits and network failures are not unavailable", () => {
    expect(isUnavailable(new LedgerError("events.get", 401))).toBe(false);
    expect(isUnavailable(new LedgerError("events.get", 429))).toBe(false);
    expect(isUnavailable(new TypeError("fetch failed"))).toBe(false);
  });

  test("only failures that can't succeed on retry are permanent", () => {
    const permanent = [400, 401, 404, 405, 422, 501, 408, 429, 500, 503].map(
      (status) => isPermanent(new LedgerError("events.get", status))
    );
    expect(permanent).toEqual([
      true,
      true,
      true,
      true,
      true,
      true,
      false,
      false,
      false,
      false,
    ]);
    expect(isPermanent(new TypeError("fetch failed"))).toBe(false);
  });
});
