import type { SqlError } from "@effect/sql/SqlError";
import { PgClient } from "@effect/sql-pg";
import { Config, Effect, Layer, Redacted } from "effect";
import { EventStore, NotFound, StoreError, Viewer } from "../store";
import { makeAppend } from "./append";
import { makeChain } from "./chain";
import { makeDeployMatcher } from "./match";
import { makePeople } from "./people";
import { makeSearch } from "./search";
import { makeTimeline } from "./timeline";
import { makeTriggers } from "./triggers";

export const searchSecret = Config.redacted("LEDGER_SEARCH_KEY").pipe(
  Config.validate({
    message: "LEDGER_SEARCH_KEY must not be empty",
    validation: (key) => Redacted.value(key).trim().length > 0,
  })
);

const operation =
  <Args extends unknown[], A, E>(
    name: string,
    run: (org: string, ...args: Args) => Effect.Effect<A, E | SqlError>
  ) =>
  (...args: Args) =>
    Effect.gen(function* () {
      const viewer = yield* Viewer;
      return yield* run(viewer.orgId, ...args);
    }).pipe(
      Effect.catchTag("SqlError", () =>
        Effect.fail(
          new StoreError({
            hint: "Check the local ledger schema and database connection",
          })
        )
      ),
      Effect.withSpan(`EventStore.${name}`)
    );

export const EventStoreLive = Layer.effect(
  EventStore,
  Effect.gen(function* () {
    const sql = yield* PgClient.PgClient;
    const secret = Redacted.value(yield* searchSecret);
    const append = makeAppend(sql, secret);
    const chain = makeChain(sql);
    return {
      append: operation("append", append),
      write: operation("write", (org, q) => append(org, q.sourceId, q.events)),
      people: operation("people", makePeople(sql)),
      timeline: operation("timeline", makeTimeline(sql)),
      search: operation("search", makeSearch(sql, secret)),
      chain: operation("chain", (org, q) =>
        chain(org, q).pipe(
          Effect.flatMap((row) =>
            row
              ? Effect.succeed(row)
              : Effect.fail(
                  new NotFound({
                    hint: "Choose a visible event or subject returned by search",
                  })
                )
          )
        )
      ),
      matchDeploy: operation("matchDeploy", makeDeployMatcher(sql)),
      trigger: operation("trigger", makeTriggers(sql)),
    } satisfies typeof EventStore.Service;
  })
);
