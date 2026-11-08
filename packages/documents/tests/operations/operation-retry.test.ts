import { describe, expect, test } from "bun:test";
import { unknownRetryAt } from "../../src/operations/operation-retry";

const now = new Date(1_000_000);
const delay = (attempts: number) =>
  unknownRetryAt(attempts, now).getTime() - now.getTime();

describe("unknownRetryAt", () => {
  test("backs off from 30 seconds and caps at 5 minutes", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 10].map(delay)).toEqual([
      30_000, 30_000, 60_000, 120_000, 240_000, 300_000, 300_000, 300_000,
    ]);
  });
});
