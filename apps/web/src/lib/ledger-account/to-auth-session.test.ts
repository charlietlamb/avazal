import { describe, expect, test } from "bun:test";
import { toAuthSession } from "@/lib/ledger-account/to-auth-session";

const base = {
  id: "ses_1",
  token: "tok_1",
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-02T00:00:00.000Z"),
  expiresAt: new Date("2026-02-01T00:00:00.000Z"),
};

describe("toAuthSession", () => {
  test("serialises dates and keeps the user agent", () => {
    expect(toAuthSession({ ...base, userAgent: "Chrome/1" })).toEqual({
      id: "ses_1",
      token: "tok_1",
      userAgent: "Chrome/1",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-02T00:00:00.000Z",
      expiresAt: "2026-02-01T00:00:00.000Z",
    });
  });

  test("uses an empty user agent when the session has none", () => {
    expect(toAuthSession({ ...base, userAgent: null }).userAgent).toBe("");
  });
});
