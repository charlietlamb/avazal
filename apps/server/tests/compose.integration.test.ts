import { expect } from "bun:test";
import { DraftStore } from "@avazal/ai/draft-store";
import { Auth } from "@avazal/auth";
import { Database } from "@avazal/db/client";
import { mailAccount, mailMessage, member, user } from "@avazal/db/schema";
import { GmailFake } from "@avazal/gmail-fake";
import type { MailAccountId } from "@avazal/mail/account";
import { NotifyMailbox } from "@avazal/mail/notify-mailbox";
import { Draft, DraftId } from "@avazal/schema/mail-ai";
import { browserSession } from "@avazal/testing/auth-session";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { ApiHarness, apiClient } from "./api-client";
import {
  accountState,
  connectWithSession,
  events,
  signUpAndOpen,
} from "./worker-harness";

const COMPOSE_ID = /^mcmp_/;

const fields = (subject: string) => ({
  to: ["Ada <ada@example.com>"],
  cc: [],
  bcc: ["audit@example.com"],
  subject,
  body: `Body of ${subject}`,
});

const seedReadyDraft = (accountId: MailAccountId) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const [message] = yield* Effect.promise(() =>
      db
        .select({
          id: mailMessage.id,
          threadId: mailMessage.threadId,
          organizationId: mailMessage.organizationId,
        })
        .from(mailMessage)
        .where(eq(mailMessage.accountId, accountId))
    );
    if (message === undefined) {
      return yield* Effect.die("no synced message");
    }
    yield* (yield* DraftStore).writeGenerated({
      accountId,
      id: DraftId.make("mdrf_compose_seed"),
      messageId: message.id,
      model: "scripted",
      now: new Date(),
      organizationId: message.organizationId,
      requestedAt: undefined,
      status: {
        _tag: "Ready",
        draft: new Draft({ body: "Sounds good.", gaps: [] }),
      },
      threadId: message.threadId,
    });
    return message.threadId;
  });

const signUpWithoutMailbox = (slug: string) =>
  Effect.gen(function* () {
    const auth = yield* Auth;
    const session = browserSession(
      (request) => auth.handler(request),
      "http://127.0.0.1:3003",
      "http://localhost:3005"
    );
    yield* signUpAndOpen(session, `${slug}@acme.test`);
    return session;
  });

const OTHER_ACCOUNT = "macc_compose_other";

const signUpWithMailbox = (slug: string) =>
  Effect.gen(function* () {
    const session = yield* signUpWithoutMailbox(slug);
    const db = yield* Database;
    yield* Effect.promise(async () => {
      const [membership] = await db
        .select({
          userId: member.userId,
          organizationId: member.organizationId,
        })
        .from(member)
        .innerJoin(user, eq(user.id, member.userId))
        .where(eq(user.email, `${slug}@acme.test`));
      const now = new Date();
      await db.insert(mailAccount).values({
        id: OTHER_ACCOUNT,
        organizationId: membership?.organizationId ?? "",
        userId: membership?.userId ?? "",
        provider: "gmail",
        email: `${slug}@example.com`,
        status: "Live",
        createdAt: now,
        updatedAt: now,
      });
    });
    return session;
  });

it.live(ApiHarness, 60_000)("compose drafts", (it) => {
  it.effect(
    "creates, lists, saves, and removes the caller's own compose drafts",
    () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const notify = yield* NotifyMailbox;
        const { accountId, session } = yield* connectWithSession("compose");
        yield* eventually(
          accountState(accountId),
          (state) => state?.status === "Live"
        );
        const delivered = yield* fake.deliver({
          from: "Grace <grace@example.com>",
          subject: "Question",
          text: "Can we talk?",
        });
        yield* notify.notify({
          emailAddress: "owner@example.com",
          historyId: delivered.historyId + 1,
        });
        yield* eventually(events(accountId), (rows) =>
          rows.some((row) => row.type === "message.synced")
        );
        const draftedThreadId = yield* seedReadyDraft(accountId);
        const call = yield* apiClient(session);

        const empty = yield* call("/v1/mail/compose");
        const first = yield* call("/v1/mail/compose", {
          method: "POST",
          body: JSON.stringify(fields("First")),
        });
        yield* Effect.sleep("5 millis");
        const second = yield* call("/v1/mail/compose", {
          method: "POST",
          body: JSON.stringify({ accountId, ...fields("Second") }),
        });
        const listed = yield* call("/v1/mail/compose");
        yield* Effect.sleep("5 millis");
        const saved = yield* call(`/v1/mail/compose/${first.body.id}`, {
          method: "PUT",
          body: JSON.stringify({
            to: ["grace@example.com"],
            cc: ["Lin <lin@example.com>"],
            bcc: [],
            subject: "First, revised",
            body: "",
          }),
        });
        const relisted = yield* call("/v1/mail/compose");
        const fetched = yield* call(`/v1/mail/compose/${first.body.id}`);
        const inbox = yield* call("/v1/mail/threads?tab=other");
        const draftsFolder = yield* call("/v1/mail/threads?folder=drafts");

        expect(empty).toEqual({ status: 200, body: [] });
        expect(first.status).toBe(201);
        expect(first.body).toMatchObject({
          accountId,
          ...fields("First"),
        });
        expect(first.body.id).toMatch(COMPOSE_ID);
        expect(second.status).toBe(201);
        expect(second.body.accountId).toBe(accountId);
        expect(
          listed.body.map(({ subject }: { subject: string }) => subject)
        ).toEqual(["Second", "First"]);
        expect(saved.status).toBe(200);
        expect(saved.body).toEqual({
          id: first.body.id,
          accountId,
          from: null,
          to: ["grace@example.com"],
          cc: ["Lin <lin@example.com>"],
          bcc: [],
          subject: "First, revised",
          body: "",
          attachments: [],
          updatedAt: saved.body.updatedAt,
        });
        expect(Date.parse(saved.body.updatedAt)).toBeGreaterThan(
          Date.parse(first.body.updatedAt)
        );
        expect(
          relisted.body.map(({ subject }: { subject: string }) => subject)
        ).toEqual(["First, revised", "Second"]);
        expect(fetched.body).toEqual(saved.body);
        expect(inbox.body.drafts).toBe(3);
        expect(draftsFolder.body.drafts).toBe(3);
        expect(
          draftsFolder.body.threads.map(
            ({ id, draft }: { id: string; draft: { status: string } }) => ({
              id,
              status: draft.status,
            })
          )
        ).toEqual([{ id: draftedThreadId, status: "Ready" }]);

        const otherCall = yield* apiClient(
          yield* signUpWithMailbox("compose-other")
        );
        const foreignList = yield* otherCall("/v1/mail/compose");
        const foreignGet = yield* otherCall(
          `/v1/mail/compose/${first.body.id}`
        );
        const foreignSave = yield* otherCall(
          `/v1/mail/compose/${first.body.id}`,
          { method: "PUT", body: JSON.stringify(fields("Hijacked")) }
        );
        const foreignRemove = yield* otherCall(
          `/v1/mail/compose/${first.body.id}`,
          { method: "DELETE" }
        );
        const foreignAccount = yield* otherCall("/v1/mail/compose", {
          method: "POST",
          body: JSON.stringify({ accountId, ...fields("Spoofed") }),
        });
        const foreignOwn = yield* otherCall("/v1/mail/compose", {
          method: "POST",
          body: JSON.stringify(fields("Own mailbox")),
        });
        const foreignInbox = yield* otherCall("/v1/mail/threads");
        const mailboxless = yield* apiClient(
          yield* signUpWithoutMailbox("compose-none")
        );
        const noMailbox = yield* mailboxless("/v1/mail/compose", {
          method: "POST",
          body: JSON.stringify(fields("Nowhere")),
        });

        expect(foreignList.body).toEqual([]);
        expect(foreignGet.status).toBe(404);
        expect(foreignSave.status).toBe(404);
        expect(foreignRemove.status).toBe(404);
        expect(foreignAccount.status).toBe(409);
        expect(foreignAccount.body._tag).toBe("NoMailbox");
        expect(foreignOwn.status).toBe(201);
        expect(foreignOwn.body.accountId).toBe(OTHER_ACCOUNT);
        expect(foreignInbox.body.drafts).toBe(1);
        expect(noMailbox.status).toBe(409);
        expect(noMailbox.body._tag).toBe("NoMailbox");

        const removed = yield* call(`/v1/mail/compose/${first.body.id}`, {
          method: "DELETE",
        });
        const removedAgain = yield* call(`/v1/mail/compose/${first.body.id}`, {
          method: "DELETE",
        });
        const gone = yield* call(`/v1/mail/compose/${first.body.id}`);
        const afterRemove = yield* call("/v1/mail/compose");
        const untouched = yield* call(`/v1/mail/compose/${second.body.id}`);

        expect(removed.status).toBe(204);
        expect(removedAgain.status).toBe(404);
        expect(gone.status).toBe(404);
        expect(afterRemove.body.map(({ id }: { id: string }) => id)).toEqual([
          second.body.id,
        ]);
        expect(untouched.body.subject).toBe("Second");
      }).pipe(Effect.scoped)
  );
});
