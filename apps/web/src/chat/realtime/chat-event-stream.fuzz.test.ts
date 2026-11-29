import { expect, test } from "bun:test";
import fc from "fast-check";
import {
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
