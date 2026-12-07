import { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import { personOf } from "@avazal/ledger/schema/person-of";
import { seqWrite } from "@avazal/ledger/store/watermark";
import { sql } from "drizzle-orm";
import { Clock, Effect, Ref, Schedule, Stream } from "effect";
import { Admin } from "./auth-tables";
import { benchEvents, benchPeople } from "./bench-org-events";
import { client, workspaceSession } from "./harness";
import { addSource, appendEvents, call } from "./ledger-calls";

const BATCH = 100;
const ASKS = 30;

interface Progress {
  readonly edges: number;
  readonly members: number;
  readonly pending: number;
}

const progressOf = (orgId: string) =>
  Effect.flatMap(Admin, (admin) =>
    Effect.promise(async () => {
      await admin.execute(
        sql`update ledger.link_jobs set due_at = now() where org_id = ${orgId} and state = 'pending' and due_at > now()`
      );
      const { rows } = await admin.execute(
        sql`select
          (select count(*) from ledger.link_jobs where org_id = ${orgId} and state in ('pending', 'leased'))::int as pending,
          (select count(*) from ledger.work_members where org_id = ${orgId})::int as members,
          (select count(*) from ledger.edges where org_id = ${orgId})::int as edges`
      );
      return rows[0] as unknown as Progress;
    })
  );

const settle = (orgId: string) =>
  Effect.gen(function* () {
    const last = yield* Ref.make<Progress | undefined>(undefined);
    const steady = Effect.flatMap(progressOf(orgId), (now) =>
      Ref.getAndSet(last, now).pipe(
        Effect.map(
          (before) =>
            now.pending === 0 &&
            before?.members === now.members &&
            before.edges === now.edges
        )
      )
    );
    yield* Effect.repeat(steady, {
      schedule: Schedule.spaced("2 seconds"),
      until: (done) => done,
    });
  });

const identify = (orgId: string, userId: string) =>
  Effect.flatMap(LedgerDatabase, (db) =>
    Effect.promise(() =>
      seqWrite(db, orgId, async (tx) => {
        const { rows } = await tx.execute(
          sql`select nextval('ledger.seq')::int as seq`
        );
        const seq = Number(rows[0]?.seq);
        for (const person of benchPeople) {
          const personId =
            person.n === 0 ? personOf(userId) : `per_bench_${person.n}`;
          for (const actor of [person.slack, person.github, person.linear]) {
            await tx.execute(
              sql`insert into ledger.identities (org_id, actor, person_id, tier, confidence, applied, seq) values (${orgId}, ${actor}, ${personId}, 'verified', 1, true, ${seq})`
            );
          }
        }
        const me = benchPeople[0]?.slack ?? "";
        await tx.execute(
          sql`insert into ledger.asks (org_id, id, root, addressee, asker, kind, reason, first_event_id, last_event_id, last_asked_at, seq)
            select ${orgId}, 'ask_' || lpad(n::text, 26, '0'), subject, ${me}, actor, 'reply', 'mention', id, id, occurred_at, ${seq}
            from (
              select row_number() over (order by seq desc) as n, subject, actor, id, occurred_at
              from ledger.events
              where org_id = ${orgId} and type = 'slack.message.posted' and actor <> ${me}
              order by seq desc
              limit ${ASKS}
            ) asked`
        );
        return { seq, result: undefined };
      })
    )
  );

export const seedBenchOrg = (events: number) =>
  Effect.gen(function* () {
    const send = yield* client;
    const session = yield* workspaceSession(`bench-${events}@ledger.test`);
    yield* addSource(session.orgId);
    const now = yield* Clock.currentTimeMillis;
    yield* Stream.fromIterable(benchEvents(events, now)).pipe(
      Stream.grouped(BATCH),
      Stream.mapEffect((batch) => appendEvents(session, [...batch]), {
        concurrency: 2,
      }),
      Stream.runDrain
    );
    const appended = yield* Clock.currentTimeMillis;
    yield* settle(session.orgId);
    yield* Effect.log("bench org seeded").pipe(
      Effect.annotateLogs({
        events,
        appendSeconds: (appended - now) / 1000,
        settleSeconds: ((yield* Clock.currentTimeMillis) - appended) / 1000,
      })
    );
    yield* identify(session.orgId, session.userId);
    const created = yield* call(
      send,
      "keys.create",
      { name: "bench", scopes: ["ledger:read"] },
      session
    );
    return { send, session, key: created.body.secret as string };
  });
