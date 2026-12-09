import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto";
import { mailAccount, account as oauthAccount } from "@avazal/db/schema";
import { seedOrganization } from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { MailAccountId, MailMessageId } from "@avazal/schema/mail/events";
import { it } from "@avazal/testing/effect-test";
import { eq, sql } from "drizzle-orm";
import { Effect, Layer } from "effect";
import type { ProviderMessage } from "../src/ports/mail-provider";
import {
  MailAccounts,
  MailAccountsLive,
} from "../src/repositories/accounts/mail-accounts";
import { MailStore, MailStoreLive } from "../src/repositories/mail-store";
import {
  ReadyPages,
  ReadyPagesLive,
} from "../src/repositories/sync/ready-pages";

const EPOCH = new Date(0);
const accountId = MailAccountId.make("macc_ready");
const at = (minute: number) => new Date(Date.UTC(2026, 0, 1, 0, minute));

const header = (
  id: string,
  minute: number,
  labelIds: readonly string[],
  from = "Ada <ada@example.com>"
): ProviderMessage => ({
  providerMessageId: id,
  providerThreadId: "t1",
  from,
  to: "owner@example.com",
  cc: "Bo <bo@example.com>, cy@example.com",
  headers: { "list-id": "x" },
  labelIds,
  subject: "Checkout broken",
  snippet: `snippet ${id}`,
  internalDate: at(minute),
});

const messageId = (id: string) => MailMessageId.make(`mmsg_${id}`);

const Harness = Layer.mergeAll(
  MailStoreLive,
  ReadyPagesLive,
  MailAccountsLive
).pipe(
  Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

it.layer(Harness)("ready pages", (it) => {
  it.effect(
    "page synced Gmail messages once their bodies land, oldest sync first",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const store = yield* MailStore;
        const pages = yield* ReadyPages;
        const viewer = yield* seedOrganization("ready");
        yield* Effect.promise(async () => {
          await db.insert(oauthAccount).values({
            id: "ready-grant",
            providerId: "gmail",
            accountId: "ready-google-user",
            userId: viewer.userId,
            createdAt: EPOCH,
            updatedAt: EPOCH,
          });
          await db.insert(mailAccount).values({
            id: accountId,
            authAccountId: "ready-grant",
            organizationId: viewer.organizationId,
            userId: viewer.userId,
            provider: "gmail",
            email: "owner@example.com",
            status: "Live",
            syncCursor: { _tag: "Gmail", historyId: "100" },
            backfillCompletedAt: EPOCH,
            createdAt: EPOCH,
            updatedAt: EPOCH,
          });
        });
        const account = yield* store.load(accountId);
        if (account === undefined) {
          return yield* Effect.die("account missing");
        }
        const messages = [
          { ...header("a1", 1, ["INBOX"]), gmailHistoryId: "101" },
          header("a2", 2, ["SENT"], "Owner <owner@example.com>"),
          header("a3", 3, ["DRAFT"]),
        ];
        yield* store.applyChanges(
          account,
          {
            headers: messages,
            relabeled: [],
            deleted: [],
            cursor: { _tag: "Gmail", historyId: 102n },
            gmailAdditions: new Map([
              ["a1", "101"],
              ["a2", "102"],
            ]),
            synced: "all",
          },
          messages.map((message) => ({
            threadId: "mthr_t1",
            messageId: messageId(message.providerMessageId),
          })),
          at(100)
        );
        const binding = {
          accountId,
          email: "OWNER@example.com",
          organizationId: viewer.organizationId,
          userId: viewer.userId,
        };
        const page = (now: Date, after: { at: string; id: string } | null) =>
          pages.page({ ...binding, after, limit: 10, now, since: EPOCH });

        expect(
          yield* pages.mailboxes(viewer.organizationId, viewer.userId)
        ).toEqual([{ id: accountId, email: "owner@example.com" }]);
        expect((yield* page(at(101), null)).messages).toEqual([]);

        yield* store.storeBodies(
          account,
          ["a1", "a2"].map((id) => ({
            messageId: messageId(id),
            text: `body ${id}`,
            html: null,
            attachments: [],
          })),
          at(100)
        );
        const ready = yield* page(at(101), null);
        expect(ready.messages).toEqual([
          expect.objectContaining({
            id: "a1",
            gmailAddition: {
              historyId: "101",
              grantGeneration: account.gmailGrantGeneration,
            },
            threadId: "t1",
            rootId: "a1",
            from: { email: "ada@example.com", name: "Ada" },
            to: [{ email: "owner@example.com" }],
            cc: [
              { email: "bo@example.com", name: "Bo" },
              { email: "cy@example.com" },
            ],
            body: "body a1",
            headers: { "list-id": "x" },
            labels: ["INBOX"],
            url: "https://mail.google.com/mail/u/owner@example.com/#all/t1",
          }),
          expect.objectContaining({
            id: "a2",
            gmailAddition: null,
            rootId: "a1",
            body: "body a2",
          }),
        ]);
        expect((yield* page(at(101), ready.next)).messages).toEqual([]);
        expect((yield* page(at(100), null)).messages).toEqual([]);

        yield* Effect.promise(() =>
          db.execute(sql`update mail_messages set synced_at = case provider_message_id
              when 'a1' then '2026-01-01 01:40:00.000100+00'::timestamptz
              else '2026-01-01 01:40:00.000900+00'::timestamptz end
            where account_id = ${accountId}`)
        );
        const one = (after: { at: string; id: string } | null) =>
          pages.page({
            ...binding,
            after,
            limit: 1,
            now: at(101),
            since: EPOCH,
          });
        const first = yield* one(null);
        const second = yield* one(first.next);
        const third = yield* one(second.next);
        expect(
          [first, second, third].map(({ messages }) =>
            messages.map(({ id }) => id)
          )
        ).toEqual([["a1"], ["a2"], []]);

        for (const mismatch of [
          { accountId: "another-mailbox" },
          { organizationId: "another-org" },
          { userId: "another-user" },
          { email: "changed@example.com" },
        ]) {
          expect(
            yield* pages.page({
              ...binding,
              ...mismatch,
              after: first.next,
              limit: 10,
              now: at(101),
              since: EPOCH,
            })
          ).toEqual({ messages: [], next: first.next });
        }

        const mailboxes = yield* MailAccounts;
        expect(yield* mailboxes.beginDisconnect(accountId, at(101))).toBe(true);
        expect((yield* page(at(101), null)).messages).toEqual([
          expect.objectContaining({ id: "a1", gmailAddition: null }),
          expect.objectContaining({ id: "a2", gmailAddition: null }),
        ]);

        yield* Effect.promise(() =>
          db
            .update(mailAccount)
            .set({ disconnectStartedAt: null })
            .where(eq(mailAccount.id, accountId))
        );
        const other = yield* seedOrganization("ready-other");
        for (const grant of [
          { providerId: "gmail", userId: other.userId },
          { providerId: "google", userId: viewer.userId },
        ]) {
          yield* Effect.promise(() =>
            db
              .update(oauthAccount)
              .set(grant)
              .where(eq(oauthAccount.id, "ready-grant"))
          );
          expect(yield* page(at(101), first.next)).toEqual({
            messages: [],
            next: first.next,
          });
          expect(
            yield* pages.mailboxes(viewer.organizationId, viewer.userId)
          ).toEqual([]);
        }
        yield* Effect.promise(() =>
          db
            .update(oauthAccount)
            .set({ providerId: "gmail" })
            .where(eq(oauthAccount.id, "ready-grant"))
        );
        expect((yield* page(at(101), null)).messages).toEqual([
          expect.objectContaining({ id: "a1", gmailAddition: null }),
          expect.objectContaining({ id: "a2", gmailAddition: null }),
        ]);

        for (const state of [
          { status: "ReauthRequired" },
          { status: "Disconnected" },
          { status: "Live", provider: "sandbox" },
          { provider: "gmail", authAccountId: null },
        ]) {
          yield* Effect.promise(() =>
            db
              .update(mailAccount)
              .set(state)
              .where(eq(mailAccount.id, accountId))
          );
          expect(yield* page(at(101), first.next)).toEqual({
            messages: [],
            next: first.next,
          });
        }
      })
  );

  it.effect("a just-linked mailbox is listed, a disconnected one is not", () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const pages = yield* ReadyPages;
      const viewer = yield* seedOrganization("ready-status");
      yield* Effect.promise(async () => {
        await db.insert(oauthAccount).values({
          id: "connecting-grant",
          providerId: "gmail",
          accountId: "connecting-google-user",
          userId: viewer.userId,
          createdAt: EPOCH,
          updatedAt: EPOCH,
        });
        await db.insert(mailAccount).values(
          (["Connecting", "Disconnected", "ReauthRequired"] as const).map(
            (status) => ({
              id: MailAccountId.make(`macc_${status}_${viewer.organizationId}`),
              authAccountId:
                status === "Connecting" ? "connecting-grant" : null,
              organizationId: viewer.organizationId,
              userId: viewer.userId,
              provider: "gmail",
              email: `${status}@example.com`,
              status,
              createdAt: EPOCH,
              updatedAt: EPOCH,
            })
          )
        );
      });
      expect(
        yield* pages.mailboxes(viewer.organizationId, viewer.userId)
      ).toEqual([
        {
          id: `macc_Connecting_${viewer.organizationId}`,
          email: "Connecting@example.com",
        },
      ]);
    })
  );
});
