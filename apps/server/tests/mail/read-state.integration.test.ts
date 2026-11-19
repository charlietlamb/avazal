import { expect } from "bun:test";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { NotifyMailbox } from "@avazal/mail/services/sync/notify-mailbox";
import { MailSync } from "@avazal/mail/services/sync/sync-mailbox";
import type { MailAccountId } from "@avazal/schema/mail/events";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { Effect } from "effect";
import { type ApiCall, ApiHarness, apiClient } from "../api-client";
import {
  accountState,
  connectWithSession,
  events,
} from "../worker/worker-harness";

type Connection = Effect.Effect.Success<ReturnType<typeof connectWithSession>>;

interface Row {
  readonly id: string;
  readonly subject: string;
  readonly unread: boolean;
}

const TABS = ["needs_reply", "updates", "other"] as const;

const act = (call: ApiCall, threadId: string, action: string) =>
  call(`/v1/mail/threads/${threadId}/actions`, {
    method: "POST",
    body: JSON.stringify({ action }),
  });

const inbox = (call: ApiCall) =>
  Effect.map(
    Effect.forEach(TABS, (tab) => call(`/v1/mail/threads?tab=${tab}`)),
    (pages) => ({
      rows: pages.flatMap(({ body }) => body.threads as readonly Row[]),
      unread: TABS.reduce(
        (total, tab) => total + Number(pages[0]?.body.unreadCounts[tab]),
        0
      ),
      primaryUnread: Number(pages[0]?.body.primaryUnread),
    })
  );

const unreadOf = (call: ApiCall, threadId: string) =>
  Effect.map(
    inbox(call),
    ({ rows }) => rows.find((row) => row.id === threadId)?.unread
  );

const unreadInGmail = (ids: readonly string[]) =>
  Effect.flatMap(GmailFake, (fake) =>
    Effect.forEach(ids, (id) =>
      Effect.map(fake.labelsOf(id), (labels) => labels?.includes("UNREAD"))
    )
  );

const batchModifyCalls = Effect.flatMap(GmailFake, (fake) =>
  Effect.map(
    fake.requests(),
    (requests) =>
      requests.filter((request) => request.path.endsWith("/batchModify")).length
  )
);

const messageFetches = Effect.flatMap(GmailFake, (fake) =>
  Effect.map(
    fake.requests(),
    (requests) =>
      requests.filter((request) => request.query.includes("format=metadata"))
        .length
  )
);

const syncedTo = (accountId: MailAccountId, historyId: number) =>
  eventually(
    accountState(accountId),
    (state) =>
      Number((state?.cursor as { historyId?: string } | null)?.historyId) >=
      historyId
  );

const notify = (accountId: MailAccountId, historyId: number) =>
  Effect.gen(function* () {
    yield* (yield* NotifyMailbox).notify({
      emailAddress: "owner@example.com",
      historyId,
    });
    yield* syncedTo(accountId, historyId);
  });

const nudgeSync = (accountId: MailAccountId) =>
  Effect.gen(function* () {
    const marker = yield* (yield* GmailFake).deliver({
      from: "owner@example.com",
      to: "lin@example.com",
      subject: "Nudge",
      text: "Moves the history forward",
      labelIds: ["SENT"],
    });
    yield* notify(accountId, marker.historyId);
  });

const connection: { current?: Connection } = {};

const connectOnce = Effect.gen(function* () {
  if (connection.current) {
    return connection.current;
  }
  const connected = yield* connectWithSession("read-state");
  yield* eventually(
    accountState(connected.accountId),
    (state) => state?.status === "Live"
  );
  connection.current = connected;
  return connected;
});

const setup = (slug: string) =>
  Effect.gen(function* () {
    const fake = yield* GmailFake;
    const { accountId, session } = yield* connectOnce;
    const first = yield* fake.deliver({
      from: "Ada <ada@example.com>",
      subject: `Plans ${slug}`,
      text: "First",
      threadId: `thread-${slug}`,
      internalDate: Date.now() - 120_000,
    });
    const second = yield* fake.deliver({
      from: "Ada <ada@example.com>",
      subject: `Re: Plans ${slug}`,
      text: "Second",
      threadId: `thread-${slug}`,
      internalDate: Date.now() - 60_000,
    });
    yield* notify(accountId, second.historyId);
    const call = yield* apiClient(session);
    const { rows } = yield* eventually(inbox(call), (page) =>
      page.rows.some((row) => row.subject === `Re: Plans ${slug}`)
    );
    const threadId =
      rows.find((row) => row.subject === `Re: Plans ${slug}`)?.id ?? "";
    return { accountId, call, threadId, ids: [first.id, second.id] };
  });

it.live(ApiHarness, 90_000)("read state", (it) => {
  it.effect(
    "opening marks the whole thread read at once and then in Gmail, Shift+U marks the latest message unread",
    () =>
      Effect.gen(function* () {
        const { call, threadId, ids } = yield* setup("open");
        const before = yield* inbox(call);

        const read = yield* act(call, threadId, "markRead");
        const afterRead = yield* inbox(call);
        const readInGmail = yield* eventually(unreadInGmail(ids), (labels) =>
          labels.every((unread) => unread === false)
        );

        const unread = yield* act(call, threadId, "markUnread");
        const afterUnread = yield* inbox(call);
        const unreadInGmailAfter = yield* eventually(
          unreadInGmail(ids),
          (labels) => labels[1] === true
        );
        const missing = yield* act(call, "mthr_missing", "markRead");
        const invalid = yield* act(call, threadId, "explode");

        expect(before.unread).toBe(1);
        expect([read.status, afterRead.unread]).toEqual([204, 0]);
        expect(afterRead.rows.find((row) => row.id === threadId)?.unread).toBe(
          false
        );
        expect(readInGmail).toEqual([false, false]);
        expect([unread.status, afterUnread.unread]).toEqual([204, 1]);
        expect(unreadInGmailAfter).toEqual([false, true]);
        expect([missing.status, invalid.status]).toEqual([404, 400]);
        yield* act(call, threadId, "archive");
      }).pipe(Effect.scoped)
  );

  it.effect(
    "the badge counts unread Gmail Primary threads only, like Gmail",
    () =>
      Effect.gen(function* () {
        const { accountId, call, threadId } = yield* setup("primary");
        const before = yield* inbox(call);
        const promo = yield* (yield* GmailFake).deliver({
          from: "deals@shop.example",
          subject: "Sale",
          text: "50% off",
          labelIds: ["INBOX", "UNREAD", "CATEGORY_PROMOTIONS"],
        });
        yield* notify(accountId, promo.historyId);
        const withPromo = yield* eventually(
          inbox(call),
          (page) => page.unread === before.unread + 1
        );
        yield* act(call, threadId, "markRead");
        const afterRead = yield* inbox(call);

        expect(withPromo.primaryUnread).toBe(before.primaryUnread);
        expect(afterRead.primaryUnread).toBe(before.primaryUnread - 1);
        yield* act(call, threadId, "archive");
        const promoThread = withPromo.rows.find(
          (row) => row.subject === "Sale"
        );
        yield* act(call, promoThread?.id ?? "", "archive");
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a read change made in Gmail flows back with a live event, and the echo of our own change adds none",
    () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const { accountId, call, threadId, ids } = yield* setup("gmail");
        const synced = Effect.map(events(accountId), (rows) =>
          rows
            .filter((row) => row.type !== "message.ready")
            .map((row) => row.type)
        );

        yield* act(call, threadId, "markRead");
        yield* eventually(unreadInGmail(ids), (labels) =>
          labels.every((unread) => unread === false)
        );
        const beforeEcho = yield* synced;
        yield* nudgeSync(accountId);
        const afterEcho = yield* synced;
        const stillRead = yield* unreadOf(call, threadId);

        const fetchesBefore = yield* messageFetches;
        yield* fake.modify(ids[1] ?? "", { add: ["UNREAD"] });
        const changed = yield* fake.modify(ids[0] ?? "", { add: ["STARRED"] });
        yield* notify(accountId, changed?.historyId ?? 0);
        const fromGmail = yield* eventually(
          unreadOf(call, threadId),
          (unread) => unread === true
        );
        const afterGmail = yield* synced;

        expect((yield* messageFetches) - fetchesBefore).toBe(0);

        expect(beforeEcho.at(-1)).toBe("thread.changed");
        expect(afterEcho.slice(beforeEcho.length)).toEqual(["message.synced"]);
        expect(stillRead).toBe(false);
        expect(fromGmail).toBe(true);
        expect(afterGmail.slice(afterEcho.length)).toEqual([
          "mailbox.relabeled",
        ]);
        yield* act(call, threadId, "archive");
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a sync racing an unpushed change keeps the local intent, and 5xx and 429 from Gmail are retried",
    () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const mailSync = yield* MailSync;
        const { accountId, call, threadId, ids } = yield* setup("retry");
        const callsBefore = yield* batchModifyCalls;
        yield* Effect.forEach(Array.from({ length: 8 }), () =>
          fake.failNext("/messages/batchModify", 503)
        );

        yield* act(call, threadId, "markRead");
        const raced = yield* fake.modify(ids[0] ?? "", { add: ["STARRED"] });
        yield* mailSync.sync(accountId, "push");
        const duringOutage = yield* unreadInGmail(ids);
        const localDuringOutage = yield* unreadOf(call, threadId);
        const afterOutage = yield* eventually(
          unreadInGmail(ids),
          (labels) => labels.every((unread) => unread === false),
          20_000
        );
        const callsAfterOutage = yield* batchModifyCalls;

        yield* fake.rateLimit("2 seconds");
        yield* act(call, threadId, "markUnread");
        const afterRateLimit = yield* eventually(
          unreadInGmail(ids),
          (labels) => labels[1] === true,
          20_000
        );
        const callsAfterRateLimit = yield* batchModifyCalls;
        yield* nudgeSync(accountId);

        expect(raced?.labelIds).toContain("UNREAD");
        expect(duringOutage).toEqual([true, true]);
        expect(localDuringOutage).toBe(false);
        expect(afterOutage).toEqual([false, false]);
        expect(callsAfterOutage - callsBefore).toBeGreaterThan(4);
        expect(afterRateLimit).toEqual([false, true]);
        expect(callsAfterRateLimit - callsAfterOutage).toBeGreaterThan(1);
        expect(yield* unreadOf(call, threadId)).toBe(true);
      }).pipe(Effect.scoped)
  );
});
