import { expect } from "bun:test";
import { Calendars } from "@avazal/calendar/repositories/calendars";
import { Database } from "@avazal/db/client";
import { mailAccount, mailMessage, mailThread } from "@avazal/db/schema";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { testJobQueueConfig } from "@avazal/jobs/test-job-queue";
import { MailStore } from "@avazal/mail/repositories/mail-store";
import { MailJobs } from "@avazal/mail/services/mail-jobs";
import { NotifyMailbox } from "@avazal/mail/services/sync/notify-mailbox";
import { MailSync } from "@avazal/mail/services/sync/sync-mailbox";
import { toMailAccountId } from "@avazal/schema/mail/events";
import { scopesFor } from "@avazal/schema/providers/capability";
import { startLink } from "@avazal/testing/auth-session";
import { TestQueue } from "@avazal/testing/aws/test-queue";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { and, eq, sql } from "drizzle-orm";
import { Clock, Effect, Layer } from "effect";
import { GrantFollowUpsLive } from "../../src/adapters/grant-follow-ups";
import { messagesOf, threadsOf } from "../security/sealed-mail";
import { jobsSettled } from "../worker/jobs-settled";
import {
  accountState,
  connect,
  events,
  signUpWithSession,
  WEB_URL,
  WorkerHarness,
} from "../worker/worker-harness";

const DAY_MS = 86_400_000;

it.live(GrantFollowUpsLive.pipe(Layer.provideMerge(WorkerHarness)), 60_000)(
  "WorkerLive without a Gmail grant",
  (it) => {
    it.effect("skips old jobs and resumes the same mailbox after consent", () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const db = yield* Database;
        const jobs = yield* MailJobs;
        const sync = yield* MailSync;
        const session = yield* signUpWithSession("identity-only");
        const scopes = scopesFor(["mail", "calendar"]);
        yield* fake.denyScopes(
          scopes.filter((scope) => scope.startsWith("https://"))
        );
        const consent = Effect.gen(function* () {
          const authorize = yield* startLink(session, {
            providerId: "gmail",
            callbackURL: `${WEB_URL}/inbox`,
            scopes,
          });
          const redirect = yield* Effect.promise(() =>
            fetch(authorize, { redirect: "manual" })
          );
          const callback = new URL(redirect.headers.get("location") ?? "");
          yield* Effect.promise(() =>
            session.get(`${callback.pathname}${callback.search}`)
          );
        });
        yield* consent;
        const mailboxId = Effect.promise(async () => {
          const [mailbox] = await db
            .select({ id: mailAccount.id })
            .from(mailAccount);
          return toMailAccountId(mailbox?.id);
        });
        const accountId = yield* mailboxId;
        const apiRequests = () =>
          Effect.map(fake.requests(), (requests) =>
            requests.filter(({ path }) => path.startsWith("/gmail/"))
          );
        yield* jobsSettled;
        expect((yield* accountState(accountId))?.status).toBe("ReauthRequired");
        expect(yield* apiRequests()).toEqual([]);

        yield* Effect.promise(() =>
          db
            .update(mailAccount)
            .set({
              status: "Degraded",
              statusReason: "gmail 403",
              updatedAt: new Date(0),
            })
            .where(eq(mailAccount.id, accountId))
        );
        expect(yield* sync.sweepStale()).toBe(1);
        yield* eventually(
          accountState(accountId),
          (state) => state?.status === "ReauthRequired"
        );
        yield* jobs.enqueue({
          _tag: "BackfillPage",
          accountId,
          phase: "headers",
          pageToken: "old",
        });
        yield* jobsSettled;
        expect(yield* apiRequests()).toEqual([]);
        expect(yield* sync.sweepStale()).toBe(0);

        yield* fake.denyScopes(
          scopesFor(["mail"]).filter((scope) => scope.startsWith("https://"))
        );
        yield* consent;
        const calendars = yield* Calendars;
        yield* eventually(calendars.list(accountId), (stored) =>
          stored.some(({ cursor }) => cursor !== undefined)
        );
        expect(yield* apiRequests()).toEqual([]);
        expect((yield* accountState(accountId))?.status).toBe("ReauthRequired");
        expect(yield* sync.sweepStale()).toBe(0);

        yield* consent;
        expect(yield* mailboxId).toBe(accountId);
        yield* eventually(
          accountState(accountId),
          (state) => state?.status === "Live"
        );
        expect(yield* apiRequests()).not.toEqual([]);
      })
    );
  }
);

it.live(WorkerHarness, 60_000)(
  "WorkerLive rejects a Gmail scope error",
  (it) => {
    it.effect("acknowledges an explicit Gmail scope rejection", () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        yield* fake.failNext("/profile", 403, "insufficientPermissions");
        const accountId = yield* connect("scope-rejected");
        yield* jobsSettled;
        expect((yield* accountState(accountId))?.status).toBe("ReauthRequired");
        expect(yield* (yield* MailSync).sweepStale()).toBe(0);
        const requests = yield* fake.requests();
        expect(
          requests.filter(({ path }) => path.endsWith("/profile"))
        ).toHaveLength(1);
      })
    );
  }
);

const historyCalls = Effect.flatMap(GmailFake, (fake) =>
  Effect.map(
    fake.requests(),
    (requests) =>
      requests.filter((request) => request.path.endsWith("/history")).length
  )
);

const syncStateVersion = (accountId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.execute<{ version: string }>(
        sql`select xmin::text as version from mail_accounts where id = ${accountId}`
      )
    )
  ).pipe(Effect.map(({ rows }) => rows.map((row) => row.version)));

it.live(WorkerHarness, 60_000)("WorkerLive syncs a mailbox", (it) => {
  it.effect(
    "backfills, then turns a delivery into message.synced then message.ready",
    () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const notify = yield* NotifyMailbox;
        const now = yield* Clock.currentTimeMillis;
        yield* fake.deliver({
          from: "old@example.com",
          subject: "Last week",
          text: "Old",
          internalDate: now - 7 * DAY_MS,
        });
        yield* fake.deliver({
          from: "me@example.com",
          to: "you@example.com",
          subject: "Sent last week",
          text: "Sent body",
          labelIds: ["SENT"],
          internalDate: now - 6 * DAY_MS,
        });

        const accountId = yield* connect("live");
        const live = yield* eventually(
          accountState(accountId),
          (state) => state?.status === "Live"
        );
        const backfilled = yield* messagesOf(accountId);
        const afterBackfill = yield* events(accountId);

        const arrived = yield* fake.deliver({
          from: "new@example.com",
          subject: "Fresh",
          text: "Fresh body",
        });
        yield* notify.notify({
          emailAddress: "owner@example.com",
          historyId: arrived.historyId,
        });
        const afterDelivery = yield* eventually(
          events(accountId),
          (rows) => rows.length === afterBackfill.length + 2
        );
        const [synced, ready] = afterDelivery.slice(afterBackfill.length);

        expect(backfilled.map((row) => row.subject).sort()).toEqual([
          "Last week",
          "Sent last week",
        ]);
        expect(live?.cursor).toEqual({ _tag: "Gmail", historyId: "1002" });
        expect(live?.watchExpiresAt).not.toBeNull();
        expect(
          afterBackfill.map((row) => [
            row.type,
            (row.payload as { status?: { _tag: string } }).status?._tag,
          ])
        ).toEqual([
          ["mailbox.status_changed", "Backfilling"],
          ["mailbox.imported", undefined],
          ["message.ready", undefined],
          ["message.ready", undefined],
          ["mailbox.status_changed", "Live"],
        ]);
        expect([synced?.type, ready?.type]).toEqual([
          "message.synced",
          "message.ready",
        ]);
        expect((synced?.payload as { messageId: string }).messageId).toBe(
          (ready?.payload as { messageId: string }).messageId
        );
        expect(afterDelivery.map((row) => row.seq)).toEqual([
          1, 2, 3, 4, 5, 6, 7,
        ]);
      })
  );

  it.effect(
    "a repeated notification adds no event and costs one history call",
    () =>
      Effect.gen(function* () {
        const notify = yield* NotifyMailbox;
        const store = yield* MailStore;
        const db = yield* Database;
        const [account] = yield* Effect.promise(() =>
          db.select({ id: mailMessage.accountId }).from(mailMessage).limit(1)
        );
        const accountId = account?.id as Parameters<typeof store.load>[0];
        const before = yield* events(accountId);
        const callsBefore = yield* historyCalls;

        yield* notify.notify({
          emailAddress: "owner@example.com",
          historyId: "2001",
        });
        yield* notify.notify({
          emailAddress: "owner@example.com",
          historyId: "2001",
        });
        yield* notify.notify({
          emailAddress: "owner@example.com",
          historyId: "2002",
        });
        const calls = yield* eventually(
          historyCalls,
          (count) => count >= callsBefore + 2
        );
        yield* jobsSettled;

        expect(calls - callsBefore).toBe(2);
        expect((yield* historyCalls) - callsBefore).toBe(2);
        expect(yield* events(accountId)).toEqual(before);
      })
  );
});

it.live(WorkerHarness, 60_000)("WorkerLive under a burst of pushes", (it) => {
  it.effect(
    "a burst of notifications syncs once and skips the ones already covered",
    () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const notify = yield* NotifyMailbox;
        const accountId = yield* connect("burst");
        yield* eventually(
          accountState(accountId),
          (state) => state?.status === "Live"
        );
        yield* jobsSettled;
        const delivered = yield* Effect.forEach(
          Array.from({ length: 20 }),
          (_, index) =>
            fake.deliver({
              from: "burst@example.com",
              subject: `Burst ${index}`,
              text: "x",
            })
        );
        const callsBefore = yield* historyCalls;

        yield* Effect.forEach(delivered, ({ historyId }) =>
          notify.notify({ emailAddress: "owner@example.com", historyId })
        );
        yield* eventually(
          accountState(accountId),
          (state) =>
            (state?.cursor as { historyId?: string } | null)?.historyId ===
            String(delivered.at(-1)?.historyId)
        );
        yield* jobsSettled;

        expect((yield* historyCalls) - callsBefore).toBeLessThanOrEqual(
          testJobQueueConfig(yield* TestQueue).concurrency
        );
        expect(
          (yield* messagesOf(accountId)).filter((row) =>
            row.subject.startsWith("Burst")
          )
        ).toHaveLength(20);
      })
  );
});

it.live(WorkerHarness, 60_000)("WorkerLive sweeping an idle mailbox", (it) => {
  it.effect(
    "writes nothing until Gmail changes, then stores the message and moves the cursor",
    () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const mailSync = yield* MailSync;
        const accountId = yield* connect("idle");
        yield* eventually(
          accountState(accountId),
          (state) => state?.status === "Live"
        );
        yield* jobsSettled;
        const version = yield* syncStateVersion(accountId);
        const before = yield* events(accountId);

        yield* mailSync.sync(accountId, "sweep");
        expect(yield* syncStateVersion(accountId)).toEqual(version);
        expect(yield* events(accountId)).toEqual(before);

        const arrived = yield* fake.deliver({
          from: "late@example.com",
          subject: "After an idle sweep",
          text: "Late body",
        });
        yield* mailSync.sync(accountId, "sweep");
        yield* jobsSettled;

        expect((yield* accountState(accountId))?.cursor).toEqual({
          _tag: "Gmail",
          historyId: String(arrived.historyId),
        });
        expect(
          (yield* messagesOf(accountId)).map((row) => row.subject)
        ).toContain("After an idle sweep");
      })
  );
});

it.live(WorkerHarness, 60_000)("WorkerLive after history expires", (it) => {
  it.effect(
    "resyncs the last seven days, reconciles deletions and older read and inbox state, and moves the cursor forward",
    () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const notify = yield* NotifyMailbox;
        const accountId = yield* connect("expired");
        yield* eventually(
          accountState(accountId),
          (state) => state?.status === "Live"
        );
        const kept = yield* fake.deliver({
          from: "kept@example.com",
          subject: "Kept",
          text: "Kept body",
        });
        const trashed = yield* fake.deliver({
          from: "trash@example.com",
          subject: "Trashed but kept",
          text: "Trash body",
          labelIds: ["TRASH"],
        });
        const old = yield* fake.deliver({
          from: "old@example.com",
          subject: "Older than the resync window",
          text: "Old body",
          internalDate: Date.now() - 10 * DAY_MS,
        });
        const doomed = yield* fake.deliver({
          from: "doomed@example.com",
          subject: "Deleted while history expired",
          text: "Doomed body",
        });
        yield* notify.notify({
          emailAddress: "owner@example.com",
          historyId: doomed.historyId,
        });
        const before = yield* eventually(
          events(accountId),
          (rows) =>
            rows.filter((row) => row.type === "message.ready").length === 4
        );
        const idOf = (subject: string) =>
          Effect.map(
            messagesOf(accountId),
            (rows) => rows.filter((row) => row.subject === subject)[0]?.id
          );
        const doomedId = yield* idOf(doomed.subject);

        yield* fake.remove(doomed.id);
        const arrived = yield* fake.deliver({
          from: "late@example.com",
          subject: "After expiry",
          text: "Body",
        });
        yield* fake.modify(kept.id, { remove: ["UNREAD"] });
        const lastChange = yield* fake.modify(old.id, {
          remove: ["UNREAD", "INBOX"],
        });
        yield* fake.expireHistory();
        yield* notify.notify({
          emailAddress: "owner@example.com",
          historyId: arrived.historyId,
        });
        const after = yield* eventually(
          events(accountId),
          (rows) => rows.length === before.length + 4
        );
        const arrivedId = yield* idOf(arrived.subject);
        const labelsOf = (subject: string) =>
          Effect.map(
            messagesOf(accountId),
            (rows) =>
              rows.find((row) => row.subject === subject)?.providerLabels
          );

        expect(
          after
            .slice(before.length)
            .map(({ type, payload }) => [
              type,
              (payload as { messageId?: string; count?: number }).messageId ??
                (payload as { count?: number }).count,
            ])
        ).toEqual([
          ["message.synced", arrivedId],
          ["mailbox.relabeled", 2],
          ["message.deleted", doomedId],
          ["message.ready", arrivedId],
        ]);
        expect(yield* labelsOf(kept.subject)).not.toContain("UNREAD");
        expect(yield* labelsOf(old.subject)).toEqual([]);
        expect(yield* idOf(trashed.subject)).toBeDefined();
        expect((yield* accountState(accountId))?.cursor).toEqual({
          _tag: "Gmail",
          historyId: String(lastChange?.historyId),
        });
      })
  );
});

it.live(WorkerHarness, 60_000)("WorkerLive under a rate limit", (it) => {
  it.effect("defers the job until the retry time, then syncs", () =>
    Effect.gen(function* () {
      const fake = yield* GmailFake;
      const notify = yield* NotifyMailbox;
      const accountId = yield* connect("limited");
      yield* eventually(
        accountState(accountId),
        (state) => state?.status === "Live"
      );
      const before = yield* events(accountId);

      const arrived = yield* fake.deliver({
        from: "busy@example.com",
        subject: "Rate limited",
        text: "Body",
      });
      yield* fake.rateLimit("3 seconds");
      const notifiedAt = Date.now();
      yield* notify.notify({
        emailAddress: "owner@example.com",
        historyId: arrived.historyId,
      });
      yield* eventually(
        events(accountId),
        (rows) => rows.length === before.length + 2
      );
      const elapsed = Date.now() - notifiedAt;

      expect(elapsed).toBeGreaterThanOrEqual(3000);
      expect((yield* accountState(accountId))?.status).toBe("Live");
    })
  );
});

it.live(WorkerHarness, 60_000)(
  "WorkerLive after a crash before hydration",
  (it) => {
    it.effect("hydrates a committed message whose job was never enqueued", () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const store = yield* MailStore;
        const notify = yield* NotifyMailbox;
        const accountId = yield* connect("orphan");
        yield* eventually(
          accountState(accountId),
          (state) => state?.status === "Live"
        );
        const account = yield* store.load(accountId);
        const orphan = yield* fake.deliver({
          from: "orphan@example.com",
          subject: "Committed, never hydrated",
          text: "Orphan body",
        });

        yield* store.applyChanges(
          account as NonNullable<typeof account>,
          {
            headers: [
              {
                providerMessageId: orphan.id,
                providerThreadId: orphan.threadId,
                from: orphan.from,
                to: orphan.to,
                cc: "",
                headers: {},
                labelIds: orphan.labelIds,
                subject: orphan.subject,
                snippet: orphan.text,
                internalDate: new Date(orphan.internalDate),
              },
            ],
            relabeled: [],
            deleted: [],
            cursor: { _tag: "Gmail", historyId: BigInt(orphan.historyId) },
            synced: "all",
          },
          [{ threadId: "mthr_orphan", messageId: "mmsg_orphan" as never }],
          new Date()
        );
        yield* notify.notify({
          emailAddress: "owner@example.com",
          historyId: "9001",
        });
        const rows = yield* eventually(events(accountId), (all) =>
          all.some((row) => row.type === "message.ready")
        );

        expect(
          rows
            .filter((row) => row.type !== "mailbox.status_changed")
            .map((row) => [
              row.type,
              (row.payload as { messageId: string }).messageId,
            ])
        ).toEqual([
          ["message.synced", "mmsg_orphan"],
          ["message.ready", "mmsg_orphan"],
        ]);
      })
    );
  }
);

it.live(WorkerHarness, 60_000)("MailStore cursor", (it) => {
  it.effect("never moves the cursor backward", () =>
    Effect.gen(function* () {
      const store = yield* MailStore;
      const accountId = yield* connect("cursor");
      yield* eventually(
        accountState(accountId),
        (state) => state?.status === "Live"
      );
      const account = yield* store.load(accountId);

      yield* store.applyChanges(
        account as NonNullable<typeof account>,
        {
          headers: [],
          relabeled: [],
          deleted: [],
          cursor: { _tag: "Gmail", historyId: 5n },
          synced: "all",
        },
        [],
        new Date()
      );

      expect((yield* accountState(accountId))?.cursor).toEqual({
        _tag: "Gmail",
        historyId: "1000",
      });
    })
  );
});

it.live(WorkerHarness, 60_000)("WorkerLive with a Gmail draft reply", (it) => {
  it.effect(
    "keeps the thread snippet and sort time on the inbound message",
    () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const notify = yield* NotifyMailbox;
        const db = yield* Database;
        const accountId = yield* connect("drafting");
        yield* eventually(
          accountState(accountId),
          (state) => state?.status === "Live"
        );
        const now = yield* Clock.currentTimeMillis;
        const inboundAt = now - 60_000;
        const inbound = yield* fake.deliver({
          from: "client@example.com",
          subject: "Meeting",
          text: "Can we meet Tuesday?",
          snippet: "Can we meet Tuesday?",
          internalDate: inboundAt,
        });
        const draft = yield* fake.deliver({
          from: "owner@example.com",
          to: "client@example.com",
          subject: "Re: Meeting",
          text: "Half-written reply",
          snippet: "Half-written reply",
          threadId: inbound.threadId,
          labelIds: ["DRAFT"],
          internalDate: now,
        });
        yield* notify.notify({
          emailAddress: "owner@example.com",
          historyId: draft.historyId,
        });
        const threadOf = Effect.promise(() =>
          db
            .select({
              messages: sql<number>`(SELECT count(*)::int FROM mail_messages m WHERE m.thread_id = mail_threads.id)`,
            })
            .from(mailThread)
            .where(
              and(
                eq(mailThread.accountId, accountId),
                eq(mailThread.providerThreadId, inbound.threadId)
              )
            )
        );
        yield* eventually(threadOf, (rows) => rows[0]?.messages === 2);
        const thread = (yield* threadsOf(accountId)).find(
          (row) => row.providerThreadId === inbound.threadId
        );

        expect(thread?.snippet).toBe("Can we meet Tuesday?");
        expect(thread?.lastMessageAt).toEqual(new Date(inboundAt));
      })
  );
});

it.live(WorkerHarness, 60_000)("MailStore resync", (it) => {
  it.effect(
    "an unchanged message keeps its sealed cells; a new snippet reseals the row",
    () =>
      Effect.gen(function* () {
        const store = yield* MailStore;
        const db = yield* Database;
        const accountId = yield* connect("resync");
        yield* eventually(
          accountState(accountId),
          (state) => state?.status === "Live"
        );
        const account = yield* store.load(accountId);
        const apply = (snippet: string, labelIds: readonly string[]) =>
          store.applyChanges(
            account as NonNullable<typeof account>,
            {
              headers: [
                {
                  providerMessageId: "resync-1",
                  providerThreadId: "resync-thread",
                  from: "maya@example.com",
                  to: "owner@example.com",
                  cc: "",
                  headers: {},
                  labelIds,
                  subject: "Resync",
                  snippet,
                  internalDate: new Date(1_700_000_000_000),
                },
              ],
              relabeled: [],
              deleted: [],
              cursor: { _tag: "Gmail", historyId: 1n },
              synced: "all",
            },
            [{ threadId: "mthr_resync", messageId: "mmsg_resync" as never }],
            new Date()
          );
        const hex = (bytes: Uint8Array | undefined) =>
          Buffer.from(bytes ?? new Uint8Array()).toString("hex");
        const sealed = Effect.promise(async () => {
          const [message] = await db
            .select()
            .from(mailMessage)
            .where(
              and(
                eq(mailMessage.accountId, accountId),
                eq(mailMessage.providerMessageId, "resync-1")
              )
            );
          const [thread] = await db
            .select()
            .from(mailThread)
            .where(
              and(
                eq(mailThread.accountId, accountId),
                eq(mailThread.providerThreadId, "resync-thread")
              )
            );
          return {
            subject: hex(message?.subject),
            snippet: hex(message?.snippet),
            searchTerms: message?.searchTerms,
            labels: message?.providerLabels,
            threadSubject: hex(thread?.subject),
          };
        });

        yield* apply("first", ["INBOX"]);
        const first = yield* sealed;
        yield* apply("first", ["INBOX", "STARRED"]);
        const relabelled = yield* sealed;
        yield* apply("second", ["INBOX"]);
        const resnipped = yield* sealed;
        const opened = (yield* messagesOf(accountId)).filter(
          (row) => row.providerMessageId === "resync-1"
        );

        expect(relabelled).toEqual({ ...first, labels: ["INBOX", "STARRED"] });
        expect(resnipped.snippet).not.toBe(first.snippet);
        expect(resnipped.subject).not.toBe(first.subject);
        expect(resnipped.searchTerms).not.toEqual(first.searchTerms);
        expect(
          opened.map((row) => [row.subject, row.snippet, row.providerLabels])
        ).toEqual([["Resync", "second", ["INBOX"]]]);
      })
  );
});

it.live(WorkerHarness, 60_000)("WorkerLive reconciling labels", (it) => {
  it.effect(
    "repairs read and inbox state Gmail changed without a history record, and changes nothing when they match",
    () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const notify = yield* NotifyMailbox;
        const sync = yield* MailSync;
        const accountId = yield* connect("reconcile");
        yield* eventually(
          accountState(accountId),
          (state) => state?.status === "Live"
        );
        const missed = yield* fake.deliver({
          from: "missed@example.com",
          subject: "Read in Gmail, missed here",
          text: "Body",
        });
        const kept = yield* fake.deliver({
          from: "kept@example.com",
          subject: "Still unread",
          text: "Body",
        });
        yield* notify.notify({
          emailAddress: "owner@example.com",
          historyId: kept.historyId,
        });
        yield* eventually(messagesOf(accountId), (rows) => rows.length === 2);
        yield* jobsSettled;
        const cursor = (yield* accountState(accountId))?.cursor;
        yield* fake.modify(missed.id, { remove: ["UNREAD", "INBOX"] });
        yield* fake.expireHistory();
        const before = (yield* events(accountId)).length;
        const labelsOf = (subject: string) =>
          Effect.map(
            messagesOf(accountId),
            (rows) =>
              rows.find((row) => row.subject === subject)?.providerLabels
          );

        yield* sync.reconcileLabels(accountId);
        yield* sync.reconcileLabels(accountId);

        expect(yield* labelsOf(missed.subject)).toEqual([]);
        expect(yield* labelsOf(kept.subject)).toEqual(["INBOX", "UNREAD"]);
        expect(
          (yield* events(accountId)).slice(before).map((row) => row.type)
        ).toEqual(["mailbox.relabeled"]);
        expect((yield* accountState(accountId))?.cursor).toEqual(cursor);
      })
  );
});
