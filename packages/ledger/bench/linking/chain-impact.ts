import { PgClient } from "@effect/sql-pg";
import { Array as Arr, Config, Effect, Layer, Redacted } from "effect";
import { FakeJudgeLive } from "../../src/links/fake-judge";
import type { LinkAssertion } from "../../src/links/link";
import { runLinker } from "../../src/links/linker";
import {
  defaultPolicy,
  isTrusted,
  LinkPolicyDefault,
} from "../../src/links/policy";
import { currentView, type LogRow, live } from "../../src/links/revise";
import { LocalPostgresLive } from "../../src/postgres/local";
import { EventStoreLive, searchSecret } from "../../src/postgres/store";
import { fanoutWorkload } from "../fanout";
import { makeFixtures } from "../fixtures";
import { graphWorkload } from "../workload";
import { toLinkInputs } from "./link-inputs";
import { appendRun } from "./probes";
import { ratio } from "./tally";

interface RefRow {
  readonly basis: "asserted" | "derived" | "verified";
  readonly event_id: string;
  readonly org_id: string;
  readonly rel: string;
  readonly target: string;
}

const basisOf = (assertion: LinkAssertion): RefRow["basis"] => {
  if (assertion.tier === "verified") {
    return "verified";
  }
  return isTrusted(defaultPolicy, assertion) ? "asserted" : "derived";
};

const program = Effect.gen(function* () {
  const sql = yield* PgClient.PgClient;
  const runs = yield* Config.integer("LEDGER_BENCH_RUNS").pipe(
    Config.withDefault(50)
  );
  const count = yield* Config.integer("LEDGER_EVENTS").pipe(
    Config.withDefault(100_000)
  );
  const secret = Redacted.value(yield* searchSecret);
  const fixture = makeFixtures(count);
  const measure = Effect.gen(function* () {
    const graph = yield* graphWorkload(sql, fixture, secret, runs);
    const fanout = yield* fanoutWorkload(sql, fixture.hotOrgId, runs);
    return {
      rootNodes: graph.rootNodes,
      prNodes: graph.prNodes,
      cases: [...graph.cases, ...fanout].map(({ name, p50, p95 }) => ({
        name,
        p50,
        p95,
      })),
    };
  });
  yield* measure;
  const before = yield* measure;

  const { inputs, byKey } = toLinkInputs(fixture.events);
  const members = fixture.people.map((person) => ({
    ...person,
    verifiedEmails: [],
  }));
  const started = performance.now();
  const result = yield* runLinker(inputs, { members }).pipe(
    Effect.provide(Layer.merge(LinkPolicyDefault, FakeJudgeLive))
  );
  const linkerMs = performance.now() - started;

  const stored = yield* sql<{ id: string; org_id: string; dedupe_key: string }>`
    select id, org_id, dedupe_key from ledger.events
  `;
  const dbId = new Map(
    stored.map((row) => [`${row.org_id}|${row.dedupe_key}`, row.id])
  );
  const eventId = new Map<string, string>();
  const firstOfSubject = new Map<string, string>();
  for (const [key, input] of byKey) {
    const id = dbId.get(`${input.organizationId}|${key}`);
    if (id) {
      eventId.set(input.id, id);
      if (!firstOfSubject.has(input.subject)) {
        firstOfSubject.set(input.subject, id);
      }
    }
  }

  const log: LogRow[] = [];
  appendRun(log, result);
  const effective = live(currentView(log));
  const skipped = { membership: 0, unresolved: 0 };
  const rows: RefRow[] = [];
  for (const { assertion } of effective) {
    if (assertion.rel === "part_of" || assertion.to.startsWith("work:")) {
      skipped.membership += 1;
      continue;
    }
    const from =
      eventId.get(assertion.from) ?? firstOfSubject.get(assertion.from);
    if (!from) {
      skipped.unresolved += 1;
      continue;
    }
    rows.push({
      org_id: assertion.organizationId,
      event_id: from,
      target: eventId.get(assertion.to) ?? assertion.to,
      rel: assertion.rel,
      basis: basisOf(assertion),
    });
  }
  const inserted = yield* Effect.forEach(
    Arr.chunksOf(rows, 1000),
    (chunk) =>
      sql<RefRow>`
        insert into ledger.refs ${sql.insert(chunk.map((row): Record<string, string> => ({ ...row })))}
        on conflict do nothing
        returning org_id, event_id, target, rel, basis
      `,
    { concurrency: 1 }
  ).pipe(Effect.map((chunks) => chunks.flat()));
  yield* sql`analyze ledger.refs`;
  const basisCounts: Record<string, number> = {};
  for (const row of inserted) {
    basisCounts[row.basis] = (basisCounts[row.basis] ?? 0) + 1;
  }
  const after = yield* measure.pipe(
    Effect.ensuring(
      Effect.forEach(
        Arr.chunksOf(inserted, 1000),
        (chunk) => sql`
          delete from ledger.refs r
          using jsonb_to_recordset(${JSON.stringify(chunk)}::jsonb)
            as d(org_id text, event_id text, target text, rel text, basis text)
          where r.org_id = d.org_id and r.event_id = d.event_id
            and r.target = d.target and r.rel = d.rel and r.basis = d.basis
        `,
        { discard: true }
      ).pipe(Effect.zipRight(sql`analyze ledger.refs`), Effect.orDie)
    )
  );
  const restored = yield* measure;

  return {
    events: inputs.length,
    runs,
    linker: {
      wallMs: Math.round(linkerMs),
      usPerEvent: ratio(linkerMs * 1000, inputs.length),
      assertionRows: result.rows.length,
      rowsPerEvent: ratio(result.rows.length, inputs.length),
      liveRows: effective.length,
    },
    refsAdded: {
      total: inserted.length,
      perEvent: ratio(inserted.length, inputs.length),
      duplicatesOfWriterRefs: rows.length - inserted.length,
      byBasis: basisCounts,
      skipped,
    },
    before,
    after,
    restored,
  };
});

await Effect.runPromise(
  program.pipe(
    Effect.provide(EventStoreLive.pipe(Layer.provideMerge(LocalPostgresLive))),
    Effect.flatMap((report) =>
      Effect.promise(() =>
        Bun.write(Bun.stdout, `${JSON.stringify(report, null, 1)}\n`)
      )
    )
  )
);
