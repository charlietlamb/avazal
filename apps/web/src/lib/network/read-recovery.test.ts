import { describe, expect, test } from "bun:test";
import { ApiError } from "@/lib/network/api";
import {
  isReadAccessLost,
  readRecovery,
  readRetryDelay,
} from "@/lib/network/read-recovery";

const rejected = (body: Record<string, unknown>) =>
  new ApiError("/v1/chat", 422, { _tag: "ChatRejected", ...body });

const busy = (seconds: string) =>
  rejected({ reason: `Slack is busy. Try again in ${seconds}s` });

describe("read access recovery", () => {
  test("access statuses never retain readable cached content", () => {
    for (const status of [401, 403, 404]) {
      expect(isReadAccessLost(new ApiError("/v1/read", status))).toBe(true);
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
      expect(isReadAccessLost(error)).toBe(false);
      expect(readRecovery(error)).toEqual({ kind: "retryable" });
    }
  });

  test("shared access gates redact both API and directly thrown failures", () => {
    for (const _tag of [
      "AccessPending",
      "NoOrganization",
      "FeatureOff",
      "ReconnectRequired",
      "Forbidden",
      "Unauthorized",
      "NotFound",
    ]) {
      const body = { _tag, message: "Access denied", feature: "gmail" };
      for (const error of [body, new ApiError("/v1/read", 409, body)]) {
        expect(isReadAccessLost(error)).toBe(true);
        expect(readRetryDelay(error)).toBe(0);
      }
    }
  });

  test("access failure takes precedence over rate limits", () => {
    const error = rejected({ reconnect: true, retryAfterSeconds: 60 });
    expect(readRetryDelay(error)).toBe(0);
    expect(readRecovery(error)).toEqual({ kind: "access" });
  });
});

describe("read cooldown recovery", () => {
  test("supports the deployed legacy wire contract without new server metadata", () => {
    expect(readRecovery(busy("60"))).toEqual({
      kind: "rate-limited",
      cooldownMs: 60_000,
    });
    expect(readRetryDelay(busy("11"))).toBe(11_000);
  });

  test("prefers optional structured retry seconds on the new wire contract", () => {
    expect(
      readRetryDelay(
        rejected({
          reason: "Slack is busy. Try again in 60s",
          retryAfterSeconds: 1.5,
        })
      )
    ).toBe(1500);
    expect(readRetryDelay(rejected({ retryAfterSeconds: 30 }))).toBe(30_000);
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
        readRetryDelay(new ApiError("/v1/read", 429, { retryAfterSeconds }))
      ).toBe(60_000);
    }
  });

  test("bounds finite values and legacy numbers without overflowing timers", () => {
    for (const seconds of [0, 0.001, 1, 60, 1000, Number.MAX_VALUE]) {
      const delay = readRetryDelay(rejected({ retryAfterSeconds: seconds }));
      expect(Number.isFinite(delay)).toBe(true);
      expect(delay).toBeGreaterThanOrEqual(1000);
      expect(delay).toBeLessThanOrEqual(2_147_483_647);
    }
    expect(readRetryDelay(busy("0"))).toBe(1000);
    expect(readRetryDelay(busy("999999"))).toBe(999_999_000);
    expect(
      readRetryDelay(rejected({ retryAfterSeconds: Number.MAX_VALUE }))
    ).toBe(2_147_483_647);
    expect(readRetryDelay(busy("9".repeat(400)))).toBe(60_000);
  });

  test("honors an hour-long provider cooldown in both wire formats", () => {
    expect(readRetryDelay(busy("3600"))).toBe(3_600_000);
    expect(readRetryDelay(rejected({ retryAfterSeconds: 3600 }))).toBe(
      3_600_000
    );
    expect(
      readRetryDelay(
        new ApiError("/v1/read", 429, {
          retryAfterSeconds: 3600,
        })
      )
    ).toBe(3_600_000);
  });

  test("invalid metadata falls back only to an actual legacy rate limit", () => {
    for (const retryAfterSeconds of [
      -1,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      "2",
      null,
    ]) {
      expect(readRetryDelay(rejected({ retryAfterSeconds }))).toBe(1000);
      expect(
        readRetryDelay(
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
      expect(readRetryDelay(error)).toBe(1000);
      expect(readRecovery(error)).toEqual({ kind: "retryable" });
    }
  });
});
