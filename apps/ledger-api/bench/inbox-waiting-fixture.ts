import { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import { seqWrite } from "@avazal/ledger/store/watermark";
import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { benchPeople } from "../tests/support/bench-org-events";
import { appendEvents } from "../tests/support/ledger-calls";
import type { Transport } from "./ledger-transport";

const WAITING_ASKS = 40;
const PAGE_SIZE = 25;
const viewer = benchPeople(1)[0]?.slack ?? "";

const OpenAsks = Schema.Array(
  Schema.Struct({
    org_id: Schema.String,
    id: Schema.String,
    subject: Schema.String,
    actor: Schema.String,
    last_event_at: Schema.DateFromString,
  })
);

export const populateWaiting = Effect.gen(function* () {
  const db = yield* LedgerDatabase;
  const { rows } = yield* Effect.promise(() =>
    db.execute(sql`
      select e.org_id, e.id, e.subject, e.actor,
        (select max(latest.occurred_at) from ledger.events latest where latest.org_id = e.org_id) as last_event_at
      from ledger.events e
      join ledger.work_members m on m.org_id = e.org_id and m.subject = e.subject
        and m.kind = 'part_of' and m.until_seq is null
      join ledger.work_items w on w.org_id = m.org_id and w.id = m.work_id
      where e.type = 'github.pull_request.review_requested' and e.actor is not null and w.state = 'open'
        and exists (
          select 1 from ledger.identities i
          where i.org_id = e.org_id and i.actor = ${viewer} and i.applied and i.until_seq is null
        )
      order by e.occurred_at desc, e.id
      limit ${WAITING_ASKS}
    `)
  );
  const asks = yield* Schema.decodeUnknown(OpenAsks)(rows);
  const orgId = asks[0]?.org_id;
  if (
    orgId === undefined ||
    asks.length !== WAITING_ASKS ||
    asks.some((ask) => ask.org_id !== orgId)
  ) {
    return yield* Effect.dieMessage(
      "Populated Waiting requires one benchmark org with forty open review requests"
    );
  }
  yield* appendEvents(
    { orgId, userId: "bench-waiting" },
    asks.flatMap(({ id, subject, actor, last_event_at }) => {
      const at = last_event_at.getTime();
      const message = {
        type: "slack.message.posted",
        subject,
        refs: [],
      };
      return [
        {
          ...message,
          idempotencyKey: `bench-waiting:ask:${id}`,
          actor,
          occurredAt: new Date(at + 1).toISOString(),
          title: "Can you let me know when this ships?",
        },
        {
          ...message,
          idempotencyKey: `bench-waiting:reply:${id}`,
          actor: viewer,
          occurredAt: new Date(at + 2).toISOString(),
          title: "I’ll follow up when this ships",
        },
      ];
    })
  );
  yield* Effect.promise(() =>
    seqWrite(db, orgId, async (tx) => {
      const { rows: allocated } = await tx.execute(
        sql`select nextval('ledger.seq')::int as seq`
      );
      const seq = Number(allocated[0]?.seq);
      await tx.execute(sql`
        insert into ledger.asks (
          org_id, id, root, addressee, asker, kind, reason,
          first_event_id, last_event_id, last_asked_at, seq
        )
        select e.org_id, 'ask_wait' || lpad(p.n::text, 22, '0'), e.subject, ${viewer},
          e.actor, 'reply', 'mention', e.id, e.id, e.occurred_at, ${seq}
        from jsonb_array_elements_text(${JSON.stringify(asks.map(({ id }) => id))}::jsonb) with ordinality p(id, n)
        join ledger.events e on e.org_id = ${orgId} and e.logical_id = 'src_api:bench-waiting:ask:' || p.id
      `);
      return { seq, result: undefined };
    })
  );
});

const WaitingPage = Schema.Struct({
  items: Schema.Array(
    Schema.Struct({ ask: Schema.String, stage: Schema.Literal("waiting") })
  ),
  counts: Schema.Struct({ waiting: Schema.Number }),
});

export const verifyWaiting = (send: Transport) =>
  Effect.gen(function* () {
    const response = yield* send("/v1/inbox.list", {
      group: "waiting",
      limit: PAGE_SIZE,
    });
    const { counts, items } = yield* Schema.decodeUnknown(
      Schema.parseJson(WaitingPage)
    )(response.text);
    if (
      response.status !== 200 ||
      counts.waiting < WAITING_ASKS ||
      items.length !== PAGE_SIZE ||
      items.some(({ ask }) => !ask.startsWith("ask_wait"))
    ) {
      return yield* Effect.dieMessage(
        `Waiting fixture returned ${items.length} items and ${counts.waiting} waiting asks`
      );
    }
    return counts.waiting;
  });
