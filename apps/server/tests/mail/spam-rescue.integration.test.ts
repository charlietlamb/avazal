import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { mailMessage, mailPendingChange } from "@avazal/db/schema";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { NotifyMailbox } from "@avazal/mail/services/sync/notify-mailbox";
import type { MailAccountId } from "@avazal/schema/mail/events";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { ApiHarness, apiClient } from "../api-client";
import {
  accountState,
  connectWithSession,
  events,
} from "../worker/worker-harness";

const TABS = ["needs_reply", "waiting", "updates", "other"] as const;

const syncedCount = (accountId: MailAccountId) =>
  Effect.map(
    events(accountId),
    (rows) => rows.filter((row) => row.type === "message.synced").length
  );

it.live(ApiHarness, 90_000)("spam rescue", (it) => {
  it.effect(
    "offers a known contact's spam for rescue, moves it to the inbox in Gmail, and the echo stays silent",
    () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const notify = yield* NotifyMailbox;
        const db = yield* Database;
        const { accountId, session } = yield* connectWithSession("rescue");
        yield* eventually(
          accountState(accountId),
          (state) => state?.status === "Live"
        );
        yield* fake.deliver({
          from: "Maya Chen <maya@northwind.vc>",
          subject: "Intro call",
          text: "Great to meet you.",
          internalDate: Date.now() - 86_400_000,
        });
        yield* fake.fileAsSpam("maya@northwind.vc");
        const spam = yield* fake.deliver({
          from: "Maya Chen <maya@northwind.vc>",
          subject: "Updated term sheet",
          text: "Attached.",
        });
        const stranger = yield* fake.deliver({
          from: "Deals <promo@deals.example>",
          subject: "Win big",
          text: "Click now",
          labelIds: ["SPAM"],
        });
        yield* notify.notify({
          emailAddress: "owner@example.com",
          historyId: stranger.historyId + 1,
        });
        yield* eventually(syncedCount(accountId), (count) => count === 3);
        const call = yield* apiClient(session);
        const inboxSubjects = Effect.map(
          Effect.forEach(TABS, (tab) => call(`/v1/mail/threads?tab=${tab}`)),
          (pages) =>
            pages
              .flatMap((page) =>
                page.body.threads.map(
                  ({ subject }: { subject: string }) => subject
                )
              )
              .sort()
        );
        const rescue = yield* call("/v1/mail/threads?folder=rescue");
        const inboxBefore = yield* inboxSubjects;

        expect(yield* fake.labelsOf(spam.id)).toEqual(["SPAM", "UNREAD"]);
        expect(rescue.body.rescue).toBe(1);
        expect(
          rescue.body.threads.map(({ subject }: { subject: string }) => subject)
        ).toEqual(["Updated term sheet"]);
        expect(inboxBefore).toEqual(["Intro call"]);

        const threadId = rescue.body.threads[0].id as string;
        const acted = yield* call(`/v1/mail/threads/${threadId}/actions`, {
          method: "POST",
          body: JSON.stringify({ action: "notSpam" }),
        });
        const afterAction = yield* call("/v1/mail/threads?folder=rescue");
        const inboxAfter = yield* inboxSubjects;
        const gmailLabels = yield* eventually(
          fake.labelsOf(spam.id),
          (labels) => labels?.includes("INBOX") === true
        );
        const pending = yield* eventually(
          Effect.promise(() =>
            db
              .select({
                action: mailPendingChange.action,
                field: mailPendingChange.field,
                pushedAt: mailPendingChange.pushedAt,
              })
              .from(mailPendingChange)
              .where(eq(mailPendingChange.accountId, accountId))
          ),
          (rows) => rows.length === 1 && rows[0]?.pushedAt !== null
        );
        const stored = yield* Effect.promise(() =>
          db
            .select({ labels: mailMessage.providerLabels })
            .from(mailMessage)
            .where(eq(mailMessage.providerMessageId, spam.id))
        );

        expect(acted.status).toBe(204);
        expect(afterAction.body.rescue).toBe(0);
        expect(afterAction.body.threads).toEqual([]);
        expect(inboxAfter).toEqual(["Intro call", "Updated term sheet"]);
        expect(gmailLabels).toEqual(["UNREAD", "INBOX"]);
        expect(pending.map(({ action, field }) => ({ action, field }))).toEqual(
          [{ action: "notSpam", field: "inbox" }]
        );
        expect(stored).toEqual([{ labels: ["UNREAD", "INBOX"] }]);

        const syncedBefore = yield* syncedCount(accountId);
        const later = (yield* fake.deliver({
          from: "Lin <lin@example.com>",
          subject: "Unrelated",
          text: "Hi",
        })).historyId;
        yield* notify.notify({
          emailAddress: "owner@example.com",
          historyId: later + 1,
        });
        yield* eventually(
          accountState(accountId),
          (state) =>
            (state?.cursor as { historyId?: string } | null)?.historyId ===
            String(later)
        );

        expect(yield* syncedCount(accountId)).toBe(syncedBefore + 1);
        expect(yield* inboxSubjects).toEqual([
          "Intro call",
          "Unrelated",
          "Updated term sheet",
        ]);
        expect(
          (yield* call("/v1/mail/threads?folder=rescue")).body.rescue
        ).toBe(0);
      }).pipe(Effect.scoped)
  );
});
