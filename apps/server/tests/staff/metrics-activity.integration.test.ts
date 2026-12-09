import { expect } from "bun:test";
import { seedMember } from "@avazal/db/testing/fixtures";
import { personOf } from "@avazal/ledger/schema/person-of";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import {
  end,
  event,
  execute,
  insertEvents,
  message,
  pull,
  read,
  StaffDatabase,
  setup,
  slackEvent,
  start,
} from "./metrics-fixtures";

const before = "2025-02-04T23:59:59.999999Z";

it.effect(
  "staff counts Inbox creation and explicit done marks on shared asks only",
  () =>
    Effect.gen(function* () {
      const org = yield* setup;
      yield* insertEvents(
        org,
        sql`values ${sql.join(
          [
            slackEvent("start"),
            slackEvent("old", { at: before }),
            slackEvent("end", { at: end }),
            slackEvent("scoped", { target: "Cscoped" }),
            slackEvent("private", { target: "Cprivate" }),
            event("private-source", "private", "Copen", message),
            slackEvent("dm", { target: "Ddm" }),
            slackEvent("erased"),
            slackEvent("superseded", { current: false }),
          ],
          sql`, `
        )}`
      );
      yield* execute(sql`
      insert into ledger.erasures (org_id, source_id, scope, key, generation, erased_at)
      values (${org}, 'slack', 'message', 'erased', 1, ${start})`);
      yield* execute(sql`
      insert into ledger.asks (org_id, id, root, addressee, asker, kind, reason,
        first_event_id, last_event_id, last_asked_at, seq, until_seq)
      select org_id, id, 'root', 'viewer', 'asker', 'reply', 'mention', id, id, occurred_at, seq, null
      from ledger.events where org_id = ${org}
      union all select org_id, id, 'root', 'viewer', 'asker', 'reply', 'mention', id, id, occurred_at, seq + 1, seq + 2
      from ledger.events where org_id = ${org} and id = 'start'`);
      yield* execute(sql`
      insert into ledger.inbox_marks (org_id, person_id, ask_id, done_seq, seen_seq, updated_at)
      select org_id, 'viewer', id, seq, seq, ${start}::timestamptz
      from ledger.asks where org_id = ${org} and until_seq is null
      union all select org_id, 'other-viewer', id, seq, seq, ${start}::timestamptz
      from ledger.asks where org_id = ${org} and id = 'old'`);
      expect((yield* read).organizations[0]).toMatchObject({
        inboxCreated: 1,
        inboxMarkedDone: 1,
      });
      yield* execute(sql`
      update ledger.inbox_marks set updated_at = ${end}
      where org_id = ${org} and ask_id = 'start'`);
      expect((yield* read).organizations[0]).toMatchObject({
        inboxCreated: 1,
        inboxMarkedDone: 1,
      });
    }).pipe(Effect.provide(StaffDatabase))
);

it.effect(
  "staff break shared activity, Inbox and DMs down by member through applied identities",
  () =>
    Effect.gen(function* () {
      const org = yield* setup;
      const { memberId, userId } = yield* seedMember(org, "staff-person");
      const person = personOf(userId);
      const slackActor = "slack:user:T1:U1";
      const githubActor = "github:user:maya";
      yield* execute(sql`
      insert into ledger.identities (org_id, actor, person_id, tier, confidence, applied, seq)
      values (${org}, ${slackActor}, ${person}, 'verified', 1, true, nextval('ledger.seq')),
        (${org}, ${githubActor}, ${person}, 'verified', 1, true, nextval('ledger.seq')),
        (${org}, 'linear:user:unapplied', ${person}, 'inferred', 0.5, false, nextval('ledger.seq'))`);
      yield* insertEvents(
        org,
        sql`values ${sql.join(
          [
            slackEvent("mine", { actor: slackActor }),
            slackEvent("mine-later", {
              actor: slackActor,
              at: "2025-02-10T09:00:00Z",
            }),
            event("my-pull", "github", "1", pull, { actor: githubActor }),
            slackEvent("private-mine", {
              actor: slackActor,
              target: "Cprivate",
            }),
            slackEvent("someone-else", { actor: "slack:user:T1:U2" }),
          ],
          sql`, `
        )}`
      );
      yield* execute(sql`
      insert into ledger.asks (org_id, id, root, addressee, asker, kind, reason,
        first_event_id, last_event_id, last_asked_at, seq, until_seq)
      select org_id, 'ask-' || id, 'root', ${slackActor}, 'asker', 'reply', 'mention', id, id, occurred_at, seq, null
      from ledger.events where org_id = ${org} and id in ('someone-else', 'mine-later', 'private-mine')`);
      yield* execute(sql`
      insert into ledger.inbox_marks (org_id, person_id, ask_id, done_seq, seen_seq, updated_at)
      select org_id, ${person}, id, seq, seq, ${start}::timestamptz
      from ledger.asks where org_id = ${org} and id = 'ask-someone-else'`);
      yield* execute(sql`
      insert into ledger.bot_messages (org_id, id, person_id, reason, source_id, channel, ts, chars, body, sent_at)
      values (${org}, 'dm', ${person}, 'inbox.push', 'slack', 'Dme', '1', 0, ''::bytea, ${start}),
        (${org}, 'dm-old', ${person}, 'inbox.push', 'slack', 'Dme', '2', 0, ''::bytea, ${before})`);

      const [organization] = (yield* read).organizations;
      expect(organization?.people.map(({ id }) => id)).toEqual([
        memberId,
        expect.any(String),
      ]);
      expect(organization?.people[0]).toMatchObject({
        name: "staff-person",
        role: "member",
        accounts: ["github", "slack"],
        events: 3,
        activeDays: 2,
        lastActiveAt: new Date("2025-02-10T09:00:00Z"),
        inboxCreated: 2,
        inboxMarkedDone: 1,
        notifications: 1,
      });
      expect(organization?.people[0]?.days?.[0]).toEqual({
        slack: 1,
        github: 1,
      });
      expect(organization?.people[1]).toMatchObject({
        events: 0,
        notifications: 0,
      });
    }).pipe(Effect.provide(StaffDatabase))
);

it.effect(
  "staff counts settled shared trigger sends by logged send time and rejects missing evidence",
  () =>
    Effect.gen(function* () {
      const org = yield* setup;
      yield* insertEvents(
        org,
        sql`values ${slackEvent("shared")}, ${slackEvent("private", { target: "Cprivate" })}`
      );
      yield* execute(sql`
      insert into ledger.fires (org_id, id, trigger_id, work_id, cause, event_id,
        destination, state, outcome, delivery, created_at, settled_at)
      select ${org}, id, 'trigger', id, 'cause', event_id, channel, state, outcome,
        case when channel <> 'in_avazal' then jsonb_build_object('channel', channel, 'ts', id) end,
        case when id = 'later-missing' then ${end}::timestamptz else ${before}::timestamptz end, settled_at::timestamptz
      from (values ('confirmed', 'shared', 'Copen', 'done', 'sent', ${end}),
        ('restricted-destination', 'shared', 'Cscoped', 'done', 'sent', ${start}),
        ('private-destination', 'shared', 'Cprivate', 'done', 'sent', ${start}),
        ('private-install', 'shared', 'Copen', 'done', 'sent', ${start}),
        ('private-event', 'private', 'Copen', 'done', 'sent', ${start}),
        ('dm', 'shared', 'Ddm', 'done', 'sent', ${start}),
        ('in-app', 'shared', 'in_avazal', 'done', 'sent', ${start}),
        ('unknown', 'shared', 'Copen', 'done', 'unknown', ${start}),
        ('not-sent', 'shared', 'Copen', 'done', 'not_sent', ${start}),
        ('pending', 'shared', 'Copen', 'pending', null, null),
        ('before', 'shared', 'Copen', 'done', 'sent', ${start}),
        ('end', 'shared', 'Copen', 'done', 'sent', ${end}),
        ('later-missing', 'shared', 'Copen', 'done', 'sent', ${end}))
        as results(id, event_id, channel, state, outcome, settled_at)`);
      yield* execute(sql`
      insert into ledger.bot_messages (org_id, id, reason, refs, source_id,
        channel, ts, chars, body, sent_at)
      select org_id, id, 'trigger', array[trigger_id, id],
        case when id = 'private-install' then 'private' else 'slack' end,
        destination, id, 0, ''::bytea,
        case id when 'confirmed' then ${start}::timestamptz
          when 'before' then ${before}::timestamptz else settled_at end
      from ledger.fires where org_id = ${org}
        and id in ('confirmed', 'restricted-destination', 'private-destination', 'private-install', 'unknown', 'not-sent', 'before', 'end')`);
      expect((yield* read).organizations[0]?.notifications).toBe(1);
      yield* execute(sql`
      delete from ledger.bot_messages where org_id = ${org} and id = 'confirmed'`);
      expect((yield* read).organizations[0]?.notifications).toBeNull();
    }).pipe(Effect.provide(StaffDatabase))
);
