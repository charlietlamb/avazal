import {
  GithubDetail,
  SourceRef,
} from "@avazal/ledger/api/sources/sources-schema";
import { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import { DEFAULT_GITHUB_SCOPE } from "@avazal/ledger/schema/github-scope";
import { sql } from "drizzle-orm";
import { Clock, Effect, Option, Schedule, Schema } from "effect";
import type { Transport } from "./ledger-transport";
import { measureWriteCycle } from "./ledger-writes";
import type { Runs, Statements } from "./measure";
import { providerDeliveries } from "./provider-deliveries";
import { connectLinear, type ProviderFixtures } from "./provider-fixtures";
import { createWebhook, writeRpc } from "./write-steps";

const verifyDeliveries = (
  { actor, githubId, linearId, slackId }: ProviderFixtures,
  expected: number
) =>
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const { rows } = yield* Effect.promise(() =>
      db.execute<{ source_id: string; count: number; mapped: number }>(sql`
        select source_id, count(*)::int as count,
          count(*) filter (where state = 'done' and cardinality(event_ids) > 0)::int as mapped
        from ledger.deliveries
        where org_id = ${actor.orgId} and source_id in (${githubId}, ${linearId}, ${slackId})
        group by source_id`)
    );
    if (rows.length !== 3 || rows.some(({ count }) => count !== expected)) {
      return yield* Effect.dieMessage(
        `Expected ${expected} durable deliveries per provider; got ${JSON.stringify(rows)}`
      );
    }
    return rows;
  }).pipe(
    Effect.filterOrFail(
      (rows) => rows.every(({ mapped }) => mapped === expected),
      (rows) =>
        new Error(
          `Expected ${expected} mapped deliveries per provider; got ${JSON.stringify(rows)}`
        )
    ),
    Effect.retry(Schedule.spaced("100 millis")),
    Effect.timeout("30 seconds"),
    Effect.orDie
  );

const webhookSource = Schema.decodeUnknownOption(
  Schema.parseJson(
    Schema.extend(
      SourceRef,
      Schema.Struct({
        secret: Schema.NonEmptyString,
      })
    )
  )
);

const githubSource = Schema.decodeUnknownOption(
  Schema.parseJson(Schema.Struct({ github: GithubDetail }))
);

const measureSources = (
  send: Transport,
  fixtures: ProviderFixtures,
  config: Runs,
  record: Statements
) =>
  measureWriteCycle(
    send,
    (step, turn) =>
      Effect.gen(function* () {
        const created = webhookSource((yield* step(createWebhook)).text);
        if (Option.isNone(created)) {
          return yield* Effect.dieMessage("Invalid created webhook source");
        }
        const { id, secret } = created.value;
        yield* step(writeRpc("sources.update", { id, name: "Bench renamed" }));
        const rotated = webhookSource(
          (yield* step(writeRpc("sources.rotateSecret", { id }))).text
        );
        if (
          Option.isNone(rotated) ||
          rotated.value.id !== id ||
          rotated.value.secret === secret
        ) {
          return yield* Effect.dieMessage(
            "Webhook signing secret did not rotate"
          );
        }
        yield* step(writeRpc("sources.remove", { id }));
        const recordNew = turn % 2 === 1;
        const updated = yield* step(
          writeRpc(
            "sources.update",
            {
              id: fixtures.githubId,
              scope: { ...DEFAULT_GITHUB_SCOPE, recordNew },
            },
            "sources.update GitHub scope"
          )
        );
        const source = githubSource(updated.text);
        if (
          Option.isNone(source) ||
          source.value.github.via !== "app" ||
          source.value.github.scope.recordNew !== recordNew
        ) {
          return yield* Effect.dieMessage(
            "GitHub scope update did not take effect"
          );
        }
        yield* step(
          writeRpc(
            "sources.disconnect",
            { id: fixtures.linearId },
            "sources.disconnect Linear"
          )
        );
        yield* connectLinear(fixtures.actor);
      }),
    config,
    record
  );

export const measureEndpointWrites = (
  send: Transport,
  fixtures: ProviderFixtures,
  config: Runs,
  record: Statements
) =>
  Effect.gen(function* () {
    const intake = yield* measureWriteCycle(
      send,
      (step, turn) =>
        Effect.flatMap(Clock.currentTimeMillis, (now) =>
          Effect.forEach(providerDeliveries(turn, now), step, {
            discard: true,
          })
        ),
      config,
      record
    );
    yield* verifyDeliveries(fixtures, config.runs + config.warmup);
    const sources = yield* measureSources(send, fixtures, config, record);
    return [...sources, ...intake];
  });
