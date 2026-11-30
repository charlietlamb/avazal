import { expect, test } from "bun:test";
import { CHAT_EVENT_PAGE } from "@avazal/schema/chat/api/events";
import fc from "fast-check";
import {
  type SessionResult,
  type Step,
  SYNC_SEED,
  sessions,
  simulateSession,
} from "@/chat/realtime/sync-simulation";

test("every event survives drops, replays, duplicates and floods", async () => {
  await fc.assert(
    fc.asyncProperty(sessions, async ([scheduler, steps]) => {
      const { missed } = await simulateSession(scheduler, steps);
      expect(missed).toEqual([]);
    }),
    { seed: SYNC_SEED, numRuns: 150 }
  );
}, 60_000);

const RESYNC_EVENTS = 1460;
const settle: Step = { _tag: "settle" };

const flood = (
  steps: readonly Step[],
  check: (result: SessionResult) => void
) =>
  fc.assert(
    fc.asyncProperty(fc.scheduler(), async (scheduler) =>
      check(await simulateSession(scheduler, steps))
    ),
    { seed: SYNC_SEED, numRuns: 20 }
  );

test("a resync flood streams page by page to a live client without a catch-up or a workspace refetch", async () => {
  await flood(
    [
      { _tag: "burst", size: 3, twice: false },
      { _tag: "burst", size: RESYNC_EVENTS, twice: true },
      { _tag: "burst", size: 3, twice: false },
    ],
    ({ catchUps, missed, refetchedAll }) => {
      expect({ catchUps, missed, refetchedAll }).toEqual({
        catchUps: 0,
        missed: [],
        refetchedAll: 0,
      });
    }
  );
}, 60_000);

test("a resync flood missed while offline replays each page once and refetches only what it touched", async () => {
  await flood(
    [
      { _tag: "drop" },
      { _tag: "burst", size: RESYNC_EVENTS, twice: false },
      { _tag: "reopen" },
      settle,
      { _tag: "burst", size: 3, twice: false },
    ],
    ({ catchUps, missed, refetchedAll }) => {
      expect({ missed, refetchedAll }).toEqual({ missed: [], refetchedAll: 0 });
      expect(catchUps).toBeLessThanOrEqual(
        Math.ceil(RESYNC_EVENTS / CHAT_EVENT_PAGE) + 1
      );
    }
  );
}, 60_000);

test("only a gap longer than ten pages falls back to refetching the workspace", async () => {
  await flood(
    [
      { _tag: "drop" },
      { _tag: "burst", size: CHAT_EVENT_PAGE * 10 + 1, twice: false },
      { _tag: "reopen" },
    ],
    ({ missed, refetchedAll }) => {
      expect({ missed, refetchedAll }).toEqual({ missed: [], refetchedAll: 1 });
    }
  );
}, 60_000);
