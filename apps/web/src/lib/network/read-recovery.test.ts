import { describe, expect, test } from "bun:test";
import { ApiError } from "@/lib/network/api";
import {
  isReadAccessError,
  readRecovery,
  readRetryAfterMs,
} from "@/lib/network/read-recovery";

const rejected = (body: Record<string, unknown>) =>
  new ApiError("/v1/chat", 422, { _tag: "ChatRejected", ...body });

const busy = (seconds: string) =>
  rejected({ reason: `Slack is busy. Try again in ${seconds}s` });

describe("read access recovery", () => {
  test("access statuses never retain readable cached content", () => {
    for (const status of [401, 403, 404]) {
      expect(isReadAccessError(new ApiError("/v1/read", status))).toBe(true);
    }
  });

  test("recognizes structured access refusal and the exact legacy contract", () => {
    for (const body of [
      { reconnect: true },
      { code: "not_visible" },
      { reason: "Slack can no longer see this" },
    ]) {
      expect(readRecovery(rejected(body))).toEqual({ kind: "access" });
    }
  });

  test("does not guess access refusal from arbitrary messages or lookalike errors", () => {
    for (const error of [
      rejected({ reason: "Slack said not_visible" }),
      rejected({ reason: "Slack can no longer see this other thing" }),
      rejected({ reconnect: "true" }),
      new ApiError("/v1/read", 500, null),
      { status: 403, body: { reconnect: true } },
      new Error("not_visible"),
      undefined,
    ]) {
      expect(isReadAccessError(error)).toBe(false);
      expect(readRecovery(error)).toEqual({ kind: "retryable" });
    }
  });

  test("access failure takes precedence over rate limits", () => {
    const error = rejected({ reconnect: true, retryAfterSeconds: 60 });
    expect(readRetryAfterMs(error)).toBe(0);
    expect(readRecovery(error)).toEqual({ kind: "access" });
  });
});

describe("read cooldown recovery", () => {
  test("supports the deployed legacy wire contract without new server metadata", () => {
    expect(readRecovery(busy("60"))).toEqual({
      kind: "rate-limited",
      cooldownMs: 60_000,
    });
    expect(readRetryAfterMs(busy("11"))).toBe(11_000);
  });

  test("prefers optional structured retry seconds on the new wire contract", () => {
    expect(
      readRetryAfterMs(
        rejected({
          reason: "Slack is busy. Try again in 60s",
          retryAfterSeconds: 1.5,
        })
      )
    ).toBe(1500);
    expect(readRetryAfterMs(rejected({ retryAfterSeconds: 30 }))).toBe(30_000);
  });

  test("HTTP 429 uses the bounded default when metadata is absent or invalid", () => {
    for (const retryAfterSeconds of [
      undefined,
      null,
      -1,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      "2",
    ]) {
      expect(
        readRetryAfterMs(new ApiError("/v1/read", 429, { retryAfterSeconds }))
      ).toBe(60_000);
    }
  });

  test("bounds finite values and legacy numbers without overflowing timers", () => {
    for (const seconds of [0, 0.001, 1, 60, 1000, Number.MAX_VALUE]) {
      const delay = readRetryAfterMs(rejected({ retryAfterSeconds: seconds }));
      expect(Number.isFinite(delay)).toBe(true);
      expect(delay).toBeGreaterThanOrEqual(1000);
      expect(delay).toBeLessThanOrEqual(300_000);
    }
    expect(readRetryAfterMs(busy("0"))).toBe(1000);
    expect(readRetryAfterMs(busy("999999"))).toBe(300_000);
    expect(readRetryAfterMs(busy("9".repeat(400)))).toBe(60_000);
  });

  test("invalid metadata falls back only to an actual legacy rate limit", () => {
    for (const retryAfterSeconds of [
      -1,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      "2",
      null,
    ]) {
      expect(readRetryAfterMs(rejected({ retryAfterSeconds }))).toBe(0);
      expect(
        readRetryAfterMs(
          rejected({
            reason: "Slack is busy. Try again in 60s",
            retryAfterSeconds,
          })
        )
      ).toBe(60_000);
    }
  });

  test("preserves unrelated failures rather than parsing arbitrary error text", () => {
    for (const error of [
      new Error("Slack is busy. Try again in 60s"),
      rejected({ reason: "prefix Slack is busy. Try again in 60s" }),
      rejected({ reason: "Slack is busy. Try again in 60s suffix" }),
      rejected({ reason: "Slack is busy. Try again in 60s\n" }),
      rejected({ reason: "Slack is busy. Try again in -1s" }),
      new ApiError("/v1/read", 500, { retryAfterSeconds: 60 }),
      new ApiError("/v1/read", 422, { retryAfterSeconds: 60 }),
    ]) {
      expect(readRetryAfterMs(error)).toBe(0);
      expect(readRecovery(error)).toEqual({ kind: "retryable" });
    }
  });
});
