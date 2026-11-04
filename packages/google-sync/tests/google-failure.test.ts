import { describe, expect, test } from "bun:test";
import { errorReasons, isRateLimited } from "../src/domain/google-failure";

const body = (reason: string) =>
  JSON.stringify({ error: { code: 403, errors: [{ reason }] } });

describe("google failures", () => {
  test("reads the reasons Google gives", () => {
    expect(errorReasons(body("accessNotConfigured"))).toEqual([
      "accessNotConfigured",
    ]);
    expect(errorReasons("not json")).toEqual([]);
  });

  test("only treats quota reasons as rate limits", () => {
    expect(isRateLimited(429, [])).toBe(true);
    expect(isRateLimited(403, ["userRateLimitExceeded"])).toBe(true);
    expect(isRateLimited(403, ["quotaExceeded"])).toBe(true);
    expect(isRateLimited(403, ["accessNotConfigured"])).toBe(false);
    expect(isRateLimited(403, [])).toBe(false);
  });
});
