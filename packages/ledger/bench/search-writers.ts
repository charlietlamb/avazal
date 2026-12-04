import { Effect } from "effect";
import { EventStore, Viewer } from "../src/store";
import type { makeFixtures } from "./fixtures";
import type { FixtureEvent } from "./fixtures/fixture-event";
import { timed } from "./measure";

const batchSize = 100;
const poolSize = 1000;

export const searchWriters = (fixture: ReturnType<typeof makeFixtures>) =>
  Effect.gen(function* () {
    const store = yield* EventStore;
    const github: FixtureEvent[] = [];
    const slack: FixtureEvent[] = [];
    for (const item of fixture.events) {
      if (item.orgId !== fixture.hotOrgId) {
        continue;
      }
      if (item.source === "github" && github.length < poolSize) {
        github.push(item);
      }
      if (item.source === "slack" && slack.length < poolSize) {
        slack.push(item);
      }
      if (github.length === poolSize && slack.length === poolSize) {
        break;
      }
    }
    if (github.length !== poolSize || slack.length !== poolSize) {
      return yield* Effect.fail(
        "Not enough hot-org fixtures for search writers"
      );
    }

    const cutoff = Date.parse(fixture.asOf);
    return (pair: number, onAppend: (ms: number) => Effect.Effect<void>) =>
      Effect.forEach(
        [github, slack],
        (pool) =>
          Effect.gen(function* () {
            const start = (pair * batchSize) % poolSize;
            const batch = pool.slice(start, start + batchSize);
            const { source, sourceId } = batch[0];
            const events = batch.map(({ input }, index) => ({
              ...input,
              subject: `spike:ingest/${source}/${pair}/${index}`,
              idempotencyKey: `bench-ingest-${pair}-${index}`,
              occurredAt: new Date(
                cutoff - (Date.parse(input.occurredAt) % 3_600_000) - 1
              ).toISOString(),
            }));
            const { ms, value } = yield* timed(
              store
                .write({ sourceId, events })
                .pipe(
                  Effect.provideService(Viewer, { orgId: fixture.hotOrgId })
                )
            );
            if (
              value.items.length !== batchSize ||
              value.items.some((item) => item.status !== "created")
            ) {
              return yield* Effect.fail(
                `Search ingest rejected batch ${pair}/${source}`
              );
            }
            yield* onAppend(ms);
          }),
        { concurrency: 2, discard: true }
      );
  });
