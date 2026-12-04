import type { PgClient } from "@effect/sql-pg";
import { Clock, Data, Effect } from "effect";
import type { EventInput } from "../src/event";
import { appendStatement, lockWatermark } from "../src/postgres/append";
import { normalize } from "../src/postgres/normalize";
import { EventStore, Viewer } from "../src/store";
import type { makeFixtures } from "./fixtures";
import { benchmark, explainStatement } from "./measure";

const source = "src_zzzzzzzzzzzzzzzzzzzzzzzzzz";

class RollbackWritePlan extends Data.TaggedError("RollbackWritePlan")<{
  readonly plan: unknown;
}> {}

const verifyStatuses = (
  items: readonly { status: string }[],
  status: "created" | "duplicate"
) =>
  items.length === 100 && items.every((item) => item.status === status)
    ? Effect.void
    : Effect.fail(`Expected 100 ${status} events`);

export const writeWorkload = (
  sql: PgClient.PgClient,
  fixture: ReturnType<typeof makeFixtures>,
  secret: string,
  runs: number
) =>
  Effect.gen(function* () {
    const store = yield* EventStore;
    const now = yield* Clock.currentTimeMillis;
    const org = fixture.hotOrgId;
    const inputs: EventInput[] = [];
    for (const row of fixture.events) {
      if (row.orgId === org) {
        inputs.push(row.input);
      }
      if (inputs.length === 100) {
        break;
      }
    }

    const batch = (run: number) =>
      inputs.map((input, ord) => ({
        ...input,
        subject: `spike:bench/${now}/${run}/${ord}`,
        refs: input.refs?.map((ref, index) => ({
          ...ref,
          to: `spike:bench/${now}/ref/${index}`,
        })),
        idempotencyKey: `bench-${now}-${run}-${ord}`,
      }));
    const write = (
      events: readonly EventInput[],
      status: "created" | "duplicate"
    ) =>
      store.write({ sourceId: source, events }).pipe(
        Effect.provideService(Viewer, { orgId: org }),
        Effect.flatMap(({ items }) => verifyStatuses(items, status))
      );

    const base = batch(-1);
    yield* write(base, "created");
    yield* write(base, "duplicate");

    const append = yield* benchmark("append-100", runs, (i) =>
      write(batch(i), "created")
    );
    const replay = yield* benchmark("replay-100", runs, () =>
      write(base, "duplicate")
    );
    const statement = (events: readonly EventInput[]) =>
      appendStatement(
        sql,
        org,
        source,
        events.flatMap((input, ord) => {
          const result = normalize(input, org, secret, now, undefined);
          return result.kind === "ready" ? [{ ...result.row, ord }] : [];
        })
      );
    const explainWrite = (events: readonly EventInput[]) =>
      sql
        .withTransaction(
          Effect.gen(function* () {
            yield* lockWatermark(sql, org);
            const plan = yield* explainStatement(sql, statement(events));
            return yield* new RollbackWritePlan({ plan });
          })
        )
        .pipe(
          Effect.catchTag("RollbackWritePlan", ({ plan }) =>
            Effect.succeed(plan)
          )
        );
    const appendPlan = yield* explainWrite(batch(-2));
    const replayPlan = yield* explainWrite(base);
    return {
      cases: [
        { ...append, plan: appendPlan },
        { ...replay, plan: replayPlan },
      ],
      eventsPerSecondAtP50: 100_000 / append.p50,
      addedRows: 100 * (runs + 1),
    };
  });
