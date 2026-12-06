import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Clock, Effect } from "effect";
import { InboxStore } from "../../../src/inbox/inbox-store";
import { execute } from "../../support/test-store";
import { asPerson } from "../harness/actors";
import { judgeOffLayer } from "../harness/scenario-layer";
import { mention, say } from "../harness/slack-steps";
import { syntheticOrg } from "../harness/synthetic-org";
import type { Channel, Who } from "../org/cast";

const OPEN_ASKS = 500;
const RUNS = 60;
const WARM_UP = 5;
const P95_TARGET_MS = 150;
const askers: readonly Who[] = ["maya", "dan", "ines", "priya"];
const rooms: readonly Channel[] = ["support", "eng", "sales"];

const p95 = (samples: readonly number[]) =>
  samples.toSorted((a, b) => a - b)[Math.ceil(samples.length * 0.95) - 1] ?? 0;

it.live(judgeOffLayer, 300_000)("inbox.list at scale", (test) => {
  test.effect(
    `${OPEN_ASKS} open asks list within ${P95_TARGET_MS} ms p95`,
    () =>
      Effect.gen(function* () {
        const org = yield* syntheticOrg("p95");
        yield* Effect.forEach(
          Array.from({ length: OPEN_ASKS }, (_, index) => index),
          (index) =>
            say(
              org,
              askers[index % askers.length] ?? "maya",
              `${mention("charlie")} can you check customer ${index}'s export?`,
              {
                in: rooms[index % rooms.length] ?? "support",
                at: { day: 1 + (index % 12), hour: 8 + (index % 10) },
              }
            ),
          { discard: true }
        );
        yield* org.transport.settle;
        yield* execute(sql`analyze`);
        const store = yield* InboxStore;
        const list = store
          .list({ group: "needsYou", limit: 25 })
          .pipe(asPerson(org.id, "charlie"), Effect.orDie);
        const counts = yield* store.counts.pipe(
          asPerson(org.id, "charlie"),
          Effect.orDie
        );
        expect(counts.needsYou).toBe(OPEN_ASKS);
        const samples: number[] = [];
        for (let run = 0; run < RUNS + WARM_UP; run++) {
          const start = yield* Clock.currentTimeNanos;
          yield* list;
          const took = Number((yield* Clock.currentTimeNanos) - start) / 1e6;
          if (run >= WARM_UP) {
            samples.push(took);
          }
        }
        yield* Effect.logInfo("inbox.list p95", { p95Ms: p95(samples) });
        expect(p95(samples)).toBeLessThan(P95_TARGET_MS);
      })
  );
});
