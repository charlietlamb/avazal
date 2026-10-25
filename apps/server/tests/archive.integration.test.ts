import { expect } from "bun:test";
import { Auth } from "@avazal/auth";
import { Database } from "@avazal/db/client";
import { account } from "@avazal/db/schema";
import { GmailFake } from "@avazal/gmail-fake";
import type { MailAccountId } from "@avazal/mail/account";
import { NotifyMailbox } from "@avazal/mail/notify-mailbox";
import { browserSession } from "@avazal/testing/auth-session";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { ApiHarness, apiClient } from "./api-client";
import {
  accountState,
  connectWithSession,
  events,
  eventually,
  signUpAndOpen,
} from "./worker-harness";

const TABS = ["needs_reply", "waiting", "updates", "other"] as const;

type Call = Effect.Effect.Success<ReturnType<typeof apiClient>>;

const archive = (call: Call, threadId: string) =>
  call(`/v1/mail/threads/${threadId}/actions`, {
    method: "POST",
    body: JSON.stringify({ action: "archive" }),
  });

const syncedCount = (accountId: MailAccountId) =>
  Effect.map(
    events(accountId),
    (rows) => rows.filter((row) => row.type === "message.synced").length
  );

it.live(ApiHarness, 60_000)("archive", (it) => {
  it.effect(
    "archives a thread at once, then in Gmail, and drops it from every inbox tab for good",
    () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const notify = yield* NotifyMailbox;
        const { accountId, session } = yield* connectWithSession("archive");
        yield* eventually(
          accountState(accountId),
          (state) => state?.status === "Live"
        );
        const first = yield* fake.deliver({
          from: "Ada <ada@example.com>",
          subject: "Plans",
          text: "First",
          threadId: "thread-plans",
          internalDate: Date.now() - 120_000,
        });
        const second = yield* fake.deliver({
          from: "Ada <ada@example.com>",
          subject: "Re: Plans",
          text: "Second",
          threadId: "thread-plans",
          internalDate: Date.now() - 60_000,
        });
        const keepId = (yield* fake.deliver({
          from: "Grace <grace@example.com>",
          subject: "Keep me",
          text: "Stay",
        })).id;
        const sent = yield* fake.deliver({
          from: "owner@example.com",
          to: "lin@example.com",
          subject: "Following up",
          text: "Any news?",
          labelIds: ["SENT"],
        });
        yield* notify.notify({
          emailAddress: "owner@example.com",
          historyId: sent.historyId + 1,
        });
        yield* eventually(syncedCount(accountId), (count) => count === 4);
        const call = yield* apiClient(session);
        const subjects = Effect.map(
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
        const before = yield* subjects;
        const threadIdOf = (subject: string) =>
          Effect.map(
            Effect.forEach(TABS, (tab) => call(`/v1/mail/threads?tab=${tab}`)),
            (pages) =>
              pages
                .flatMap((page) => page.body.threads)
                .find(
                  (thread: { subject: string }) => thread.subject === subject
                ).id as string
          );
        const plans = yield* threadIdOf("Re: Plans");
        const followUp = yield* threadIdOf("Following up");

        const archived = yield* archive(call, plans);
        const archivedSent = yield* archive(call, followUp);
        const after = yield* subjects;
        const again = yield* archive(call, plans);
        const missing = yield* archive(call, "mthr_missing");
        const inboxInGmail = yield* eventually(
          Effect.forEach([first.id, second.id, keepId], (id) =>
            Effect.map(fake.labelsOf(id), (labels) => labels?.includes("INBOX"))
          ),
          (inbox) => inbox[0] === false && inbox[1] === false
        );

        expect(before).toEqual(["Following up", "Keep me", "Re: Plans"]);
        expect(archived.status).toBe(204);
        expect(archivedSent.status).toBe(204);
        expect(after).toEqual(["Keep me"]);
        expect(again.status).toBe(204);
        expect(missing.status).toBe(404);
        expect(inboxInGmail).toEqual([false, false, true]);

        const auth = yield* Auth;
        const stranger = browserSession(
          (request) => auth.handler(request),
          "http://127.0.0.1:3003",
          "http://localhost:3005"
        );
        yield* signUpAndOpen(stranger, "archive-stranger@acme.test");
        const foreign = yield* archive(yield* apiClient(stranger), plans);
        expect(foreign.status).toBe(404);

        const syncedBefore = yield* syncedCount(accountId);
        const gmailHistory = (yield* fake.deliver({
          from: "Grace <grace@example.com>",
          subject: "Keep me",
          text: "Later",
        })).historyId;
        yield* notify.notify({
          emailAddress: "owner@example.com",
          historyId: gmailHistory + 1,
        });
        yield* eventually(
          accountState(accountId),
          (state) =>
            (state?.cursor as { historyId?: string } | null)?.historyId ===
            String(gmailHistory)
        );
        const afterSync = yield* subjects;

        expect(afterSync).toEqual(["Keep me", "Keep me"]);
        expect(yield* syncedCount(accountId)).toBe(syncedBefore + 1);

        const keep = yield* threadIdOf("Keep me");
        const db = yield* Database;
        yield* Effect.promise(() =>
          db.delete(account).where(eq(account.providerId, "gmail"))
        );
        const revoked = yield* archive(call, keep);
        const status = yield* eventually(
          Effect.map(accountState(accountId), (state) => state?.status),
          (current) => current !== "Live"
        );

        expect(revoked.status).toBe(204);
        expect(yield* subjects).toEqual(["Keep me"]);
        expect(status).toBe("ReauthRequired");
      }).pipe(Effect.scoped)
  );
});
