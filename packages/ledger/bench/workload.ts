import type { PgClient } from "@effect/sql-pg";
import { Effect } from "effect";
import { chainStatement } from "../src/postgres/chain";
import { seedWave } from "../src/postgres/chain-wave";
import { deployMatchStatement } from "../src/postgres/match";
import { readCursor } from "../src/postgres/page";
import { makeSearch, searchStatement } from "../src/postgres/search";
import { makeTimeline, timelineStatement } from "../src/postgres/timeline";
import { EventStore, NotFound, Viewer } from "../src/store";
import { deployType } from "../src/trigger";
import { iterativeWaveStatement, makeIterativeChain } from "./chain-iterative";
import {
  makeMaterializedChain,
  materializedChainStatement,
  prepareMaterializedChain,
} from "./chain-materialized";
import type { makeFixtures } from "./fixtures";
import {
  benchmark,
  explainStatement,
  measureStatement,
  timed,
} from "./measure";

export const readWorkload = (
  sql: PgClient.PgClient,
  fixture: ReturnType<typeof makeFixtures>,
  secret: string,
  runs: number
) =>
  Effect.gen(function* () {
    const org = fixture.hotOrgId;
    const person = fixture.people[0].personId;
    const timeline = { person, from: fixture.todayStart, to: fixture.asOf };
    const first = yield* makeTimeline(sql)(org, timeline);
    const cursor = yield* readCursor(first.nextCursor ?? undefined);
    if (!cursor) {
      return yield* new NotFound({
        hint: "The fixture timeline needs a second page",
      });
    }
    const cases = [
      ["person-today", timelineStatement(sql, org, timeline)],
      ["person-today-page-2", timelineStatement(sql, org, timeline, cursor)],
      [
        "type-prefix-today",
        searchStatement(sql, org, secret, {
          typePrefix: "github.pull_request.",
          from: fixture.todayStart,
        }),
      ],
      [
        "blind-search",
        searchStatement(sql, org, secret, { query: fixture.searchQuery }),
      ],
      [
        "blind-search-filtered",
        searchStatement(sql, org, secret, {
          query: fixture.searchQuery,
          typePrefix: "slack.",
        }),
      ],
    ] as const;
    return yield* Effect.forEach(cases, ([name, statement]) =>
      measureStatement(sql, runs, name, statement)
    );
  });

export const graphWorkload = (
  sql: PgClient.PgClient,
  fixture: ReturnType<typeof makeFixtures>,
  secret: string,
  runs: number
) =>
  Effect.gen(function* () {
    const org = fixture.hotOrgId;
    const store = yield* EventStore;
    const match = (event: Parameters<typeof store.matchDeploy>[0]) =>
      store
        .matchDeploy(event)
        .pipe(Effect.provideService(Viewer, { orgId: org }));
    const truth = fixture.chains[0];
    const chain = { ref: truth.deploySubject };
    const [seed] = yield* seedWave(sql, org, chain.ref, 500);
    const [normal] = yield* chainStatement(sql, org, chain);
    const [wide] = yield* chainStatement(sql, org, { ref: truth.prSubject });
    const [deploy] = (yield* makeSearch(sql, secret)(org, {
      subject: chain.ref,
    })).items;
    if (!(seed?.ids.length && normal && wide && deploy)) {
      return yield* new NotFound({
        hint: "Seed the graph fixtures before benchmarking",
      });
    }
    const walkCases = yield* Effect.forEach(
      [
        ["chain-recursive", chain],
        ["chain-depth-2", { ...chain, depth: 2 }],
        ["chain-limit-5", { ...chain, limit: 5 }],
        ["chain-pr-subject", { ref: truth.prSubject }],
      ] as const,
      ([name, q]) =>
        measureStatement(sql, runs, name, chainStatement(sql, org, q))
    );
    const iterativeRun = () => makeIterativeChain(sql)(org, chain);
    const iterative = {
      ...(yield* benchmark("chain-iterative", runs, iterativeRun)),
      plan: yield* explainStatement(
        sql,
        iterativeWaveStatement(
          sql,
          org,
          seed.ids,
          seed.ids,
          501 - seed.ids.length
        )
      ),
      equivalent:
        JSON.stringify(yield* iterativeRun()) === JSON.stringify(normal),
    };
    const materialized = yield* sql.withTransaction(
      Effect.gen(function* () {
        const build = yield* timed(prepareMaterializedChain(sql, org));
        return {
          ...(yield* measureStatement(
            sql,
            runs,
            "chain-materialized",
            materializedChainStatement(sql, org, chain)
          )),
          buildMs: build.ms,
          equivalent:
            JSON.stringify(yield* makeMaterializedChain(sql)(org, chain)) ===
            JSON.stringify(normal),
        };
      })
    );
    const trigger = yield* measureStatement(
      sql,
      runs,
      "deploy-trigger",
      deployMatchStatement(sql, org, deploy.id)
    );
    const earlyExit = yield* benchmark("trigger-other-type", runs, () =>
      match({ id: deploy.id, type: "slack.message.posted" })
    );
    return {
      cases: [...walkCases, iterative, materialized, trigger, earlyExit],
      rootNodes: normal.items.length,
      prNodes: wide.items.length,
      matched: (yield* match({ id: deploy.id, type: deployType })).length,
    };
  });
