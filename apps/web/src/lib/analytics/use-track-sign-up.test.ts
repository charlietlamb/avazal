import { expect, test } from "bun:test";
import { isNewAccount } from "@/lib/analytics/use-track-sign-up";

const NOW = Date.parse("2026-11-23T17:00:00Z");

test("an account made in the last 15 minutes counts as a sign-up", () => {
  expect(isNewAccount("2026-11-23T16:50:00Z", NOW)).toBe(true);
  expect(isNewAccount(new Date("2026-11-23T16:45:00Z"), NOW)).toBe(true);
});

test("an older account signing in again does not", () => {
  expect(isNewAccount("2026-11-23T16:44:59Z", NOW)).toBe(false);
  expect(isNewAccount("2026-11-01T09:00:00Z", NOW)).toBe(false);
});
