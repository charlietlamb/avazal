import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { mailThread } from "@avazal/db/schema";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { NotifyMailbox } from "@avazal/mail/services/sync/notify-mailbox";
import type { MailAccountId } from "@avazal/schema/mail/events";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { type ApiCall, ApiHarness, apiClient } from "../api-client";
import {
  accountState,
  connectWithSession,
  events,
} from "../worker/worker-harness";

interface ListedThread {
  readonly id: string;
  readonly subject: string;
  readonly unread: boolean;
}

const act = (call: ApiCall, threadId: string, action: string) =>
  call(`/v1/mail/threads/${threadId}/actions`, {
    method: "POST",
    body: JSON.stringify({ action }),
  });

const changedCount = (accountId: MailAccountId) =>
  Effect.map(
    events(accountId),
    (rows) => rows.filter((row) => row.type === "thread.changed").length
  );

const syncedCount = (accountId: MailAccountId) =>
  Effect.map(
    events(accountId),
    (rows) => rows.filter((row) => row.type === "message.synced").length
  );

it.live(ApiHarness, 60_000)("unarchive", (it) => {
  it.effect(
    "restores an archived thread exactly as it was and does nothing to a thread already in the inbox",
    () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const notify = yield* NotifyMailbox;
        const { accountId, session } = yield* connectWithSession("unarchive");
        yield* eventually(
          accountState(accountId),
          (state) => state?.status === "Live"
        );
        const received = yield* fake.deliver({
          from: "Ada <ada@example.com>",
          subject: "Plans",
          text: "Are we on?",
          threadId: "thread-plans",
          internalDate: Date.now() - 120_000,
        });
        const sent = yield* fake.deliver({
          from: "owner@example.com",
          to: "ada@example.com",
          subject: "Re: Plans",
          text: "Checking",
          threadId: "thread-plans",
          labelIds: ["SENT"],
          internalDate: Date.now() - 60_000,
        });
        yield* fake.deliver({
          from: "Grace <grace@example.com>",
          subject: "Keep me",
          text: "Stay",
        });
        yield* notify.notify({
          emailAddress: "owner@example.com",
          historyId: sent.historyId + 1,
        });
        yield* eventually(syncedCount(accountId), (count) => count === 3);
        const call = yield* apiClient(session);
        const listed = Effect.map(
          call("/v1/mail/threads?tab=all"),
          (page): readonly ListedThread[] => page.body.threads
        );
        const plansOf = (threads: readonly ListedThread[]) =>
          threads.find((thread) => thread.subject === "Re: Plans");
        const before = plansOf(yield* listed);
        const keep = (yield* listed).find(
          (thread) => thread.subject === "Keep me"
        );
        if (before === undefined || keep === undefined) {
          throw new Error("threads did not sync");
        }
        const db = yield* Database;
        const archivedAt = Effect.map(
          Effect.promise(() =>
            db
              .select({ archivedAt: mailThread.archivedAt })
              .from(mailThread)
              .where(eq(mailThread.id, before.id))
          ),
          (rows) => rows[0]?.archivedAt ?? null
        );

        yield* act(call, before.id, "archive");
        const stamped = yield* archivedAt;
        const hidden = plansOf(yield* listed);
        const restored = yield* act(call, before.id, "unarchive");
        const after = plansOf(yield* listed);
        const cleared = yield* archivedAt;
        const gmail = yield* eventually(
          Effect.forEach([received.id, sent.id], (id) => fake.labelsOf(id)),
          (labels) => labels[0]?.includes("INBOX") === true
        );
        const changedBefore = yield* changedCount(accountId);
        const noop = yield* act(call, keep.id, "unarchive");
        const changedAfter = yield* changedCount(accountId);

        expect(stamped).not.toBeNull();
        expect(hidden).toBeUndefined();
        expect(restored.status).toBe(204);
        expect(after?.unread).toBe(before.unread);
        expect(after?.id).toBe(before.id);
        expect(cleared).toBeNull();
        expect(gmail[0]).toContain("INBOX");
        expect(gmail[1]).not.toContain("INBOX");
        expect(noop.status).toBe(204);
        expect(changedAfter).toBe(changedBefore);
      }).pipe(Effect.scoped)
  );
});
