import { describe, expect, test } from "bun:test";
import type { RecentPage } from "@avazal/chat/ports/chat-provider-types";
import { ExternalId } from "@avazal/schema/chat/ids";
import {
  advanceSeed,
  SEED_SCREEN,
  seedDone,
  seedOutcomes,
  startSeed,
} from "../../src/domain/seed-plan";

const x = (value: string) => ExternalId.make(value);
const BUSY = x("C0BUSY");
const QUIET = x("C0QUIET");
const FOREIGN = x("C0FOREIGN");

const page = (
  rows: readonly (readonly [ExternalId, number])[],
  pages = 9
): RecentPage => ({
  changes: [],
  pages,
  matches: rows.map(([conversationId, second]) => ({
    conversationId,
    messageId: x(`${second}.000100`),
    sentAt: new Date(second * 1000),
  })),
});

const busyScreen = Array.from(
  { length: SEED_SCREEN },
  (_, index) => [BUSY, 1000 - index] as const
);

describe("seed plan", () => {
  test("a full or foreign conversation is excluded and the query restarts", () => {
    const start = startSeed(new Set([BUSY, QUIET]), []);
    const next = advanceSeed(
      start,
      page([...busyScreen, [FOREIGN, 900], [QUIET, 800]])
    );
    expect([next.excluded, next.page, next.calls, seedDone(next)]).toEqual([
      [BUSY, FOREIGN],
      1,
      1,
      false,
    ]);
  });

  test("a page with nothing new filled moves to the next page", () => {
    const start = startSeed(new Set([BUSY, QUIET]), []);
    const next = advanceSeed(
      start,
      page([
        [QUIET, 800],
        [BUSY, 700],
      ])
    );
    expect([next.excluded, next.page]).toEqual([[], 2]);
  });

  test("the last page ends the seed and marks the unfilled as exhausted", () => {
    const start = startSeed(new Set([BUSY, QUIET]), []);
    const filled = advanceSeed(start, page(busyScreen));
    const last = advanceSeed(
      filled,
      page(
        [
          [QUIET, 800],
          [QUIET, 700],
        ],
        1
      )
    );
    expect([seedDone(last), seedOutcomes(last)]).toEqual([
      true,
      [
        { conversationId: BUSY, exhausted: false, oldest: new Date(951_000) },
        { conversationId: QUIET, exhausted: true, oldest: new Date(700_000) },
      ],
    ]);
  });

  test("conversations seeded by another account start excluded", () => {
    const start = startSeed(new Set([BUSY]), [BUSY]);
    expect([start.excluded, seedDone(start), seedOutcomes(start)]).toEqual([
      [BUSY],
      true,
      [],
    ]);
  });

  test("a repeated match is counted once", () => {
    const start = startSeed(new Set([QUIET]), []);
    const twice = advanceSeed(
      advanceSeed(start, page([[QUIET, 800]])),
      page([[QUIET, 800]])
    );
    expect(twice.seen.get(QUIET)?.size).toBe(1);
  });
});
