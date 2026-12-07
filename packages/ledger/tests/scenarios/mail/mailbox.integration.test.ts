import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { Directory } from "../../../src/api/directory";
import { askIdOf } from "../../../src/asks/ask-id";
import { LedgerDatabase } from "../../../src/db/ledger-database";
import { InboxStore } from "../../../src/inbox/inbox-store";
import { SubjectKey } from "../../../src/schema/envelope";
import { PersonId } from "../../../src/schema/ids";
import { emailActor } from "../../../src/sources/gmail/gmail-adapter";
import {
  bindGmail,
  disconnectGmail,
  setGmailLabels,
} from "../../../src/sources/gmail/gmail-connections";
import {
  activeMailboxes,
  advanceMailbox,
  type BoundMailbox,
  cursorOf,
} from "../../../src/sources/gmail/gmail-mailboxes";
import {
  GmailSync,
  GmailSyncLive,
} from "../../../src/sources/gmail/gmail-sync";
import { EventStore } from "../../../src/store/event-store";
import { atNextSeq, rows } from "../../support/test-store";
import { asPerson } from "../harness/actors";
import { eventsOf } from "../harness/reads";
import { linkJudgeLayer } from "../harness/scenario-layer";
import { type Org, syntheticOrg } from "../harness/synthetic-org";
import { linksOf, qualityOf } from "../linking/link-quality";
import { labelWith, oracleJudge } from "../linking/oracle-judge";
import { all, P, pr, T, ticket } from "../linking/story-steps";
import { cast, everyone, type Who } from "../org/cast";
import { BUG_SUBJECT, feedOf, mailbox, OWNER } from "./mailbox";
import { deliverMail, MemoryGmailFeed } from "./memory-feed";

const MAILBOX = "mbx_charlie";

const CastDirectory = Layer.succeed(
  Directory,
  Directory.of({
    role: () => Effect.succeedNone,
    members: () =>
      Effect.succeed({
        items: everyone.map((who) => ({
          personId: PersonId.make(cast[who].person),
          name: cast[who].name,
          email: `${who}@avazal.dev`,
          role: "member" as const,
        })),
      }),
    settings: () => Effect.die("unused"),
    apps: () => Effect.die("unused"),
  })
);

const mailLayer = GmailSyncLive.pipe(
  Layer.provide(Layer.merge(MemoryGmailFeed, CastDirectory)),
  Layer.provideMerge(linkJudgeLayer(Layer.merge(oracleJudge, CastDirectory)))
);

const idsOf = (expected: string) =>
  mailbox.filter((mail) => mail.expected === expected).map((mail) => mail.id);

const inboxOf = (org: Org) =>
  Effect.gen(function* () {
    const store = yield* InboxStore;
    const named = new Map(
      mailbox.map((mail) => [
        askIdOf(org.id, `gmail:${mail.id}`, emailActor(OWNER)),
        mail.id,
      ])
    );
    const group = (stage: "needsYou" | "done") =>
      Effect.map(store.list({ group: stage, limit: 100 }), ({ items }) =>
        items.map((item) => ({
          id: named.get(item.ask) ?? item.ask,
          chain: item.chain?.key,
        }))
      );
    return { needsYou: yield* group("needsYou"), done: yield* group("done") };
  }).pipe(asPerson(org.id, "charlie"), Effect.orDie);

const gmailSeenBy = (org: Org, who: Who) =>
  Effect.flatMap(EventStore, (store) =>
    store.tailAfter(0, 100, "concise", {})
  ).pipe(
    asPerson(org.id, who),
    Effect.orDie,
    Effect.map(({ items }) =>
      items.flatMap(({ subject }) =>
        subject.startsWith("gmail:") ? [String(subject)] : []
      )
    )
  );

const chainReadBy = (org: Org, who: Who) =>
  Effect.flatMap(EventStore, (store) =>
    store.work({ ref: SubjectKey.make("linear:ENG-409"), format: "detailed" })
  ).pipe(asPerson(org.id, who), Effect.orDie);

const chainSeenBy = (org: Org, who: Who) =>
  Effect.map(chainReadBy(org, who), ({ events }) =>
    events.map((event) => String(event.subject))
  );

const score = (found: readonly string[], wanted: readonly string[]) => {
  const hits = found.filter((id) => wanted.includes(id)).length;
  return {
    precision: found.length === 0 ? 1 : hits / found.length,
    recall: wanted.length === 0 ? 1 : hits / wanted.length,
  };
};

it.live(mailLayer, 90_000)("a realistic Gmail mailbox", (test) => {
  test.effect(
    "only mail that needs Charlie reaches his Inbox, and the bug report joins its chain",
    () =>
      Effect.gen(function* () {
        const groups = [[T("globex"), P("exportFix"), BUG_SUBJECT]];
        labelWith(groups);
        const org = yield* syntheticOrg("mail");
        const subjects = yield* all(
          ticket(org, "globex"),
          pr(org, "exportFix", "Fixes ENG-409. Pages through every row.")
        );
        const db = yield* LedgerDatabase;
        yield* bindGmail(
          db,
          {
            orgId: org.id,
            person: PersonId.make(cast.charlie.person),
            userId: "usr_charlie",
          },
          { id: MAILBOX, email: OWNER },
          new Date()
        );
        yield* deliverMail(MAILBOX, feedOf(org.start));
        yield* Effect.flatMap(GmailSync, (sync) => sync.runOnce);
        yield* org.transport.settle;

        const recorded = (yield* eventsOf(org))
          .filter((event) => event.subject.startsWith("gmail:"))
          .map((event) => event.subject.slice("gmail:".length));
        expect(recorded.toSorted()).toEqual(
          mailbox
            .filter((mail) => mail.expected !== "filtered")
            .map((mail) => mail.id)
            .toSorted()
        );

        const inbox = yield* inboxOf(org);
        const asked = inbox.needsYou.map((row) => row.id);
        const quality = score(asked, idsOf("ask"));
        console.info("gmail inbox scenario", {
          ...quality,
          needsYou: asked,
          done: inbox.done.map((row) => row.id),
        });
        expect(asked.toSorted()).toEqual(idsOf("ask").toSorted());
        expect(inbox.done.map((row) => row.id)).toEqual(idsOf("answered"));
        expect(quality).toEqual({ precision: 1, recall: 1 });

        const linked = yield* qualityOf(
          org,
          {
            name: "customer bug email",
            groups,
            play: () => Effect.succeed({}),
          },
          { ...subjects, [BUG_SUBJECT]: "gmail:m-bug" }
        );
        expect({
          merged: [...linked.found].filter((pair) => !linked.gold.has(pair)),
          missed: [...linked.gold].filter((pair) => !linked.found.has(pair)),
        }).toEqual({ merged: [], missed: [] });
        expect(
          (yield* linksOf(org)).filter((link) => link.from === "gmail:m-bug")
        ).not.toEqual([]);

        yield* atNextSeq(org.id, (seq) => [
          sql`insert into ledger.edges (org_id, key, from_ref, to_ref, rel, rel_class, tier, origin, basis, seq)
            values (${org.id}, 'linear-to-mail'::bytea, 'linear:ENG-409', 'gmail:m-bug', 'about', 'shared', 'confirmed', 'log', 'user', ${seq})`,
        ]);
        expect(
          (yield* chainSeenBy(org, "charlie")).includes("gmail:m-bug")
        ).toBe(true);
        expect((yield* chainSeenBy(org, "maya")).includes("gmail:m-bug")).toBe(
          false
        );
        expect(JSON.stringify(yield* chainReadBy(org, "charlie"))).toContain(
          "gmail:m-bug"
        );
        expect(JSON.stringify(yield* chainReadBy(org, "maya"))).not.toContain(
          "gmail:"
        );
        expect(yield* gmailSeenBy(org, "maya")).toEqual([]);
        expect((yield* gmailSeenBy(org, "charlie")).length).toBe(
          recorded.length
        );

        const joined = yield* rows<{ person_id: string }>(
          sql`select person_id from ledger.identities where org_id = ${org.id}
            and actor = ${emailActor("maya@avazal.dev")} and applied and until_seq is null`
        );
        expect(joined.map((row) => row.person_id)).toEqual([cast.maya.person]);
      })
  );

  test.effect(
    "a pass that started before a label change does not skip the new labels' backfill",
    () =>
      Effect.gen(function* () {
        const org = yield* syntheticOrg("mail-labels");
        const db = yield* LedgerDatabase;
        const source = yield* bindGmail(
          db,
          {
            orgId: org.id,
            person: PersonId.make(cast.charlie.person),
            userId: "usr_charlie",
          },
          { id: "mbx_labels", email: OWNER },
          new Date()
        );
        const mine = (rows: readonly BoundMailbox[]) =>
          rows.filter((row) => row.source_id === source);
        const [stale] = mine(yield* activeMailboxes(db));
        if (stale === undefined) {
          return yield* Effect.die("mailbox missing");
        }
        const next = { at: "2026-12-01 00:00:00+00", id: "mmsg_next" };
        yield* setGmailLabels(db, org.id, source, ["STARRED"]);
        expect(yield* advanceMailbox(db, stale, null, next)).toBe(false);
        const [fresh] = mine(yield* activeMailboxes(db));
        expect(fresh && cursorOf(fresh)).toBeNull();
        expect(fresh && (yield* advanceMailbox(db, fresh, null, next))).toBe(
          true
        );
      })
  );

  test.effect(
    "disconnecting stops the mailbox syncing and reconnecting resumes it",
    () =>
      Effect.gen(function* () {
        const org = yield* syntheticOrg("mail-off");
        const db = yield* LedgerDatabase;
        const actor = {
          orgId: org.id,
          person: PersonId.make(cast.charlie.person),
          userId: "usr_charlie",
        };
        const box = { id: "mbx_off", email: OWNER };
        const [first, second] = feedOf(org.start).filter(
          (mail) => mail.id === "m-bug" || mail.id === "m-decision"
        );
        const sync = Effect.flatMap(GmailSync, (gmail) => gmail.runOnce);
        const source = yield* bindGmail(db, actor, box, new Date());
        yield* deliverMail(box.id, [first]);
        expect(yield* sync).toBe(1);
        yield* org.transport.settle;
        expect(yield* gmailSeenBy(org, "charlie")).toEqual(["gmail:m-bug"]);

        expect(yield* disconnectGmail(db, org.id, source)).toBe(true);
        expect(yield* disconnectGmail(db, org.id, source)).toBe(false);
        yield* deliverMail(box.id, [second]);
        expect(yield* sync).toBe(0);
        yield* org.transport.settle;
        expect(yield* gmailSeenBy(org, "charlie")).toEqual([]);

        yield* bindGmail(db, actor, box, new Date());
        expect(yield* sync).toBe(1);
        expect(yield* sync).toBe(0);
        yield* org.transport.settle;
        expect((yield* gmailSeenBy(org, "charlie")).toSorted()).toEqual([
          "gmail:m-bug",
          "gmail:m-decision",
        ]);
      })
  );
});
