import { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import { personOf } from "@avazal/ledger/schema/person-of";
import { seqWrite } from "@avazal/ledger/store/watermark";
import { sql } from "drizzle-orm";
import { Clock, Effect, Ref, Schedule, Stream } from "effect";
import { Admin } from "./auth-tables";
import { type BenchPerson, benchEvents, benchPeople } from "./bench-org-events";
import { client, workspaceSession } from "./harness";
import { addSource, appendEvents, call } from "./ledger-calls";

const BATCH = 100;
const DONE_EVERY = 4;
const SEEN_EVERY = 3;
const SNOOZED_EVERY = 11;
const ADDRESSED_TO_ME_EVERY = 2;

export interface BenchScale {
  readonly asks: number;
  readonly events: number;
  readonly people: number;
}

interface Progress {
  readonly edges: number;
  readonly members: number;
  readonly pending: number;
  readonly works: number;
}

const progressOf = (orgId: string) =>
  Effect.flatMap(Admin, (admin) =>
    Effect.promise(async () => {
      await admin.execute(
        sql`delete from ledger.link_jobs where org_id = ${orgId} and state = 'pending'`
      );
      const { rows } = await admin.execute(
        sql`select
          (select count(*) from ledger.link_jobs where org_id = ${orgId} and state = 'leased')::int as pending,
          (select count(*) from ledger.work_items where org_id = ${orgId})::int as works,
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
            before.works === now.works &&
            before.edges === now.edges
        )
      )
    );
    yield* Effect.repeat(steady, {
      schedule: Schedule.spaced("3 seconds"),
      until: (done) => done,
    });
  });

const identityRows = (
  orgId: string,
  userId: string,
  people: readonly BenchPerson[],
  seq: number
) => {
  const joined = people.flatMap((person) =>
    [person.slack, person.github, person.linear].map((actor) => ({
      actor,
      personId: person.n === 0 ? personOf(userId) : `per_bench_${person.n}`,
    }))
  );
  return sql`insert into ledger.identities (org_id, actor, person_id, tier, confidence, applied, seq)
    select ${orgId}, actor, "personId", 'verified', 1, true, ${seq}
    from jsonb_to_recordset(${JSON.stringify(joined)}::jsonb) as joined(actor text, "personId" text)`;
};

const askRows = (
  orgId: string,
  me: string,
  seq: number,
  scale: BenchScale
) => sql`
  insert into ledger.asks (org_id, id, root, addressee, asker, kind, reason, first_event_id, last_event_id, last_asked_at, seq)
  select ${orgId}, 'ask_' || lpad(n::text, 26, '0'), subject,
    case when n % ${ADDRESSED_TO_ME_EVERY} = 0 then ${me} else 'slack:user:T1:U' || (n % ${scale.people}) end,
    actor, 'reply', 'mention', id, id, occurred_at, ${seq}
  from (
    select row_number() over (order by seq desc) as n, subject, actor, id, occurred_at
    from ledger.events
    where org_id = ${orgId} and type = 'slack.message.posted' and actor <> ${me}
    order by seq desc
    limit ${scale.asks}
  ) asked
  where actor <> case when n % ${ADDRESSED_TO_ME_EVERY} = 0 then ${me} else 'slack:user:T1:U' || (n % ${scale.people}) end`;

const marksSql = (orgId: string, personId: string) => sql`
  insert into ledger.inbox_marks (org_id, person_id, ask_id, done_seq, snoozed_until, seen_seq, updated_at)
  select org_id, ${personId}, id,
    case when n % ${DONE_EVERY} = 0 then seq end,
    case when n % ${SNOOZED_EVERY} = 0 then now() + interval '2 days' end,
    case when n % ${SEEN_EVERY} = 0 then seq end,
    now()
  from (
    select a.*, row_number() over (order by a.last_asked_at desc) as n
    from ledger.asks a
    where a.org_id = ${orgId} and a.addressee = (select actor from ledger.identities where org_id = ${orgId} and person_id = ${personId} and actor like 'slack:%' limit 1)
  ) mine
  where n % ${DONE_EVERY} = 0 or n % ${SNOOZED_EVERY} = 0 or n % ${SEEN_EVERY} = 0`;

const identify = (orgId: string, userId: string, scale: BenchScale) =>
  Effect.flatMap(LedgerDatabase, (db) =>
    Effect.promise(() =>
      seqWrite(db, orgId, async (tx) => {
        const { rows } = await tx.execute(
          sql`select nextval('ledger.seq')::int as seq`
        );
        const seq = Number(rows[0]?.seq);
        const people = benchPeople(scale.people);
        await tx.execute(identityRows(orgId, userId, people, seq));
        const me = people[0]?.slack ?? "";
        await tx.execute(askRows(orgId, me, seq, scale));
        await tx.execute(marksSql(orgId, personOf(userId)));
        return { seq, result: undefined };
      })
    )
  );

export const seedBenchOrg = (scale: BenchScale) =>
  Effect.gen(function* () {
    const send = yield* client;
    const session = yield* workspaceSession(
      `bench-${scale.events}@ledger.test`
    );
    yield* addSource(session.orgId);
    const now = yield* Clock.currentTimeMillis;
    yield* Stream.fromIterable(
      benchEvents(scale.events, now, benchPeople(scale.people))
    ).pipe(
      Stream.grouped(BATCH),
      Stream.mapEffect((batch) => appendEvents(session, [...batch]), {
        concurrency: 4,
      }),
      Stream.runDrain
    );
    const appended = yield* Clock.currentTimeMillis;
    yield* settle(session.orgId);
    yield* Effect.log("bench org seeded").pipe(
      Effect.annotateLogs({
        ...scale,
        appendSeconds: (appended - now) / 1000,
        settleSeconds: ((yield* Clock.currentTimeMillis) - appended) / 1000,
      })
    );
    yield* identify(session.orgId, session.userId, scale);
    const created = yield* call(
      send,
      "keys.create",
      { name: "bench", scopes: ["ledger:read"] },
      session
    );
    return { send, session, key: created.body.secret as string };
  });
