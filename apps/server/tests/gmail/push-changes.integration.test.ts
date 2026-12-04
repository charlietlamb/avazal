import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { mailAccount, mailMessage } from "@avazal/db/schema";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { MailStore } from "@avazal/mail/repositories/mail-store";
import { NotifyMailbox } from "@avazal/mail/services/sync/notify-mailbox";
import { MailSync } from "@avazal/mail/services/sync/sync-mailbox";
import type { MailAccountId } from "@avazal/schema/mail/events";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { eq } from "drizzle-orm";
import { Effect, Either } from "effect";
import { withOpenedSubjects } from "../security/sealed-mail";
import {
  accountState,
  connect,
  events,
  WorkerHarness,
} from "../worker/worker-harness";

const BATCH_MODIFY = "/messages/batchModify";

const batchModifyCalls = Effect.flatMap(GmailFake, (fake) =>
  Effect.map(
    fake.requests(),
    (requests) =>
      requests.filter((request) => request.path.endsWith(BATCH_MODIFY)).length
  )
);

const syncedMailbox = (slug: string, subjects: readonly string[]) =>
  Effect.gen(function* () {
    const fake = yield* GmailFake;
    const notify = yield* NotifyMailbox;
    const accountId = yield* connect(slug);
    yield* eventually(
      accountState(accountId),
      (state) => state?.status === "Live"
    );
    const delivered = yield* Effect.forEach(subjects, (subject) =>
      fake.deliver({ from: `${slug}@example.com`, subject, text: subject })
    );
    yield* notify.notify({
      emailAddress: "owner@example.com",
      historyId: (delivered.at(-1)?.historyId ?? 0) + 1,
    });
    const stored = yield* eventually(
      storedMessages(accountId),
      (rows) => rows.length === subjects.length
    );
    const db = yield* Database;
    const [viewer] = yield* Effect.promise(() =>
      db
        .select({
          organizationId: mailAccount.organizationId,
          userId: mailAccount.userId,
        })
        .from(mailAccount)
        .where(eq(mailAccount.id, accountId))
    );
    return {
      accountId,
      viewer: viewer ?? { organizationId: "", userId: "" },
      threadOf: (subject: string) =>
        stored.find((row) => row.subject === subject)?.threadId ?? "",
      gmailIdOf: (subject: string) =>
        delivered.find((message) => message.subject === subject)?.id ?? "",
    };
  });

const storedMessages = (accountId: MailAccountId) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({
          accountId: mailMessage.accountId,
          providerMessageId: mailMessage.providerMessageId,
          subject: mailMessage.subject,
          threadId: mailMessage.threadId,
          labels: mailMessage.providerLabels,
        })
        .from(mailMessage)
        .where(eq(mailMessage.accountId, accountId))
    )
  ).pipe(Effect.flatMap(withOpenedSubjects));

const localLabels = (accountId: MailAccountId, subject: string) =>
  Effect.map(
    storedMessages(accountId),
    (rows) => rows.find((row) => row.subject === subject)?.labels
  );

it.live(WorkerHarness, 60_000)("MailSync.pushChanges", (it) => {
  it.effect(
    "drops a change Gmail rejects, restores Gmail's labels locally, and never retries it",
    () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const store = yield* MailStore;
        const sync = yield* MailSync;
        const mailbox = yield* syncedMailbox("rejected", ["Bad batch"]);
        const before = yield* eventually(events(mailbox.accountId), (rows) =>
          rows.some(({ type }) => type === "message.ready")
        );
        const callsBefore = yield* batchModifyCalls;

        yield* store.applyThreadAction(
          mailbox.viewer,
          mailbox.threadOf("Bad batch"),
          "archive",
          new Date()
        );
        const archivedLocally = yield* localLabels(
          mailbox.accountId,
          "Bad batch"
        );
        yield* fake.failNext(BATCH_MODIFY, 400);
        const first = yield* Effect.either(sync.pushChanges(mailbox.accountId));
        const second = yield* Effect.either(
          sync.pushChanges(mailbox.accountId)
        );
        const added = (yield* events(mailbox.accountId)).slice(before.length);

        expect(archivedLocally).toEqual(["UNREAD"]);
        expect(Either.isRight(first)).toBe(true);
        expect(Either.isRight(second)).toBe(true);
        expect((yield* batchModifyCalls) - callsBefore).toBe(1);
        expect(yield* fake.labelsOf(mailbox.gmailIdOf("Bad batch"))).toEqual([
          "INBOX",
          "UNREAD",
        ]);
        expect(yield* localLabels(mailbox.accountId, "Bad batch")).toEqual([
          "INBOX",
          "UNREAD",
        ]);
        expect(added.map((row) => [row.type, row.payload])).toEqual([
          [
            "thread.changed",
            {
              _tag: "thread.changed",
              accountId: mailbox.accountId,
              threadId: mailbox.threadOf("Bad batch"),
            },
          ],
          [
            "thread.action_failed",
            {
              _tag: "thread.action_failed",
              accountId: mailbox.accountId,
              threadId: mailbox.threadOf("Bad batch"),
              action: "archive",
            },
          ],
          [
            "mailbox.relabeled",
            {
              _tag: "mailbox.relabeled",
              accountId: mailbox.accountId,
              count: 1,
              threadIds: [mailbox.threadOf("Bad batch")],
            },
          ],
        ]);
        expect((yield* accountState(mailbox.accountId))?.status).toBe("Live");
      })
  );
});

it.live(WorkerHarness, 60_000)("MailSync.pushChanges under errors", (it) => {
  it.effect(
    "pushes the other groups when one fails transiently and keeps the mailbox Live",
    () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const store = yield* MailStore;
        const sync = yield* MailSync;
        const mailbox = yield* syncedMailbox("flaky", [
          "Archive me",
          "Read me",
        ]);
        const now = Date.now();

        yield* store.applyThreadAction(
          mailbox.viewer,
          mailbox.threadOf("Archive me"),
          "archive",
          new Date(now - 2000)
        );
        yield* store.applyThreadAction(
          mailbox.viewer,
          mailbox.threadOf("Read me"),
          "markRead",
          new Date(now - 1000)
        );
        yield* Effect.forEach([1, 2, 3, 4], () =>
          fake.failNext(BATCH_MODIFY, 503)
        );
        const failed = yield* Effect.either(
          sync.pushChanges(mailbox.accountId)
        );
        const afterFailure = yield* Effect.forEach(
          ["Archive me", "Read me"],
          (subject) => fake.labelsOf(mailbox.gmailIdOf(subject))
        );
        const statusAfterFailure = (yield* accountState(mailbox.accountId))
          ?.status;
        const retried = yield* Effect.either(
          sync.pushChanges(mailbox.accountId)
        );

        expect(Either.isLeft(failed) && failed.left._tag).toBe("Transient");
        expect(afterFailure).toEqual([["INBOX", "UNREAD"], ["INBOX"]]);
        expect(statusAfterFailure).toBe("Live");
        expect(Either.isRight(retried)).toBe(true);
        expect(yield* fake.labelsOf(mailbox.gmailIdOf("Archive me"))).toEqual([
          "UNREAD",
        ]);
      })
  );
});
