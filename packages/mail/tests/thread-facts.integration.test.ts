import { expect } from "bun:test";
import { CryptoMemoryKmsLive } from "@avazal/crypto/layers";
import { Database } from "@avazal/db/client";
import {
  googleSyncState,
  mailAccount,
  mailMessage,
  mailThread,
} from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { seedOrganization } from "@avazal/testing/fixtures";
import { TestDatabase } from "@avazal/testing/test-database";
import { asc, eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { MailAccountId } from "../src/domain/account";
import { MailMessageId } from "../src/domain/events";
import type { ProviderMessage } from "../src/ports/mail-provider";
import {
  type ChangeBatch,
  MailStore,
  MailStoreLive,
} from "../src/repositories/mail-store";

const EPOCH = new Date(0);
const accountId = MailAccountId.make("macc_facts");

const at = (minute: number) => new Date(Date.UTC(2026, 0, 1, 0, minute));

const header = (
  id: string,
  threadId: string,
  minute: number,
  labelIds: readonly string[],
  headers: Readonly<Record<string, string>> = {}
): ProviderMessage => ({
  providerMessageId: id,
  providerThreadId: threadId,
  from: "Ada <ada@example.com>",
  to: "owner@example.com",
  cc: "",
  headers,
  labelIds,
  subject: `Subject ${threadId}`,
  snippet: `Snippet ${id}`,
  internalDate: at(minute),
});

const batch = (
  headers: readonly ProviderMessage[],
  deleted: readonly string[] = []
): ChangeBatch => ({ headers, deleted, cursor: undefined, synced: "all" });

const newIds = (headers: readonly ProviderMessage[]) =>
  headers.map((message) => ({
    threadId: `mthr_${message.providerThreadId}`,
    messageId: MailMessageId.make(`mmsg_${message.providerMessageId}`),
  }));

interface StoredMessage {
  readonly autoSubmitted: boolean;
  readonly deliveryReport: boolean;
  readonly id: string;
  readonly internalDate: Date;
  readonly labels: readonly string[];
  readonly threadId: string;
}

const newestFirst = (left: StoredMessage, right: StoredMessage) =>
  right.internalDate.getTime() - left.internalDate.getTime() ||
  right.id.localeCompare(left.id);

const latestOf = (messages: readonly StoredMessage[]) =>
  [...messages].sort(
    (left, right) =>
      Number(left.deliveryReport) - Number(right.deliveryReport) ||
      Number(left.autoSubmitted) - Number(right.autoSubmitted) ||
      newestFirst(left, right)
  )[0];

const expectedFacts = (messages: readonly StoredMessage[]) => {
  const has = (label: string) => (message: StoredMessage) =>
    message.labels.includes(label);
  const sent = messages.filter((message) => !has("DRAFT")(message));
  const inbound = sent
    .filter((message) => !(has("SENT")(message) || message.deliveryReport))
    .sort(newestFirst);
  return {
    inInbox: messages.some(has("INBOX")),
    hasUnread: messages.some(has("UNREAD")),
    messageCount: sent.length,
    latestMessageId: latestOf(sent)?.id ?? null,
    latestInboundMessageId: inbound[0]?.id ?? null,
  };
};

const factsConsistent = Effect.gen(function* () {
  const db = yield* Database;
  const [threads, messages] = yield* Effect.promise(() =>
    Promise.all([
      db
        .select({
          id: mailThread.id,
          inInbox: mailThread.inInbox,
          hasUnread: mailThread.hasUnread,
          messageCount: mailThread.messageCount,
          latestMessageId: mailThread.latestMessageId,
          latestInboundMessageId: mailThread.latestInboundMessageId,
        })
        .from(mailThread)
        .where(eq(mailThread.accountId, accountId))
        .orderBy(asc(mailThread.id)),
      db
        .select({
          id: mailMessage.id,
          threadId: mailMessage.threadId,
          labels: mailMessage.providerLabels,
          internalDate: mailMessage.internalDate,
          autoSubmitted: mailMessage.autoSubmitted,
          deliveryReport: mailMessage.deliveryReport,
        })
        .from(mailMessage)
        .where(eq(mailMessage.accountId, accountId)),
    ])
  );
  expect(threads).toEqual(
    threads.map((thread) => ({
      id: thread.id,
      ...expectedFacts(
        messages.filter((message) => message.threadId === thread.id)
      ),
    }))
  );
  return threads;
});

const Harness = MailStoreLive.pipe(
  Layer.provideMerge(CryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

it.layer(Harness)("derived thread facts", (it) => {
  it.effect(
    "stay consistent across sync, thread actions, bodies and deletes",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const store = yield* MailStore;
        const viewer = yield* seedOrganization("facts");
        yield* Effect.promise(async () => {
          await db.insert(mailAccount).values({
            id: accountId,
            organizationId: viewer.organizationId,
            userId: viewer.userId,
            provider: "gmail",
            email: "owner@example.com",
            status: "Live",
            createdAt: EPOCH,
            updatedAt: EPOCH,
          });
          await db.insert(googleSyncState).values({
            accountId,
            organizationId: viewer.organizationId,
            updatedAt: EPOCH,
          });
        });
        const account = yield* store.load(accountId);
        if (account === undefined) {
          return yield* Effect.die("account missing");
        }
        const sync = (
          headers: readonly ProviderMessage[],
          deleted: readonly string[] = []
        ) =>
          store.applyChanges(
            account,
            batch(headers, deleted),
            newIds(headers),
            at(100)
          );

        yield* sync([
          header("a1", "a", 1, ["INBOX", "UNREAD"]),
          header("a2", "a", 2, ["SENT"]),
          header("a3", "a", 3, ["DRAFT"]),
          header("b1", "b", 4, []),
          header("b2", "b", 5, ["INBOX"], { "auto-submitted": "auto-replied" }),
        ]);
        const synced = yield* factsConsistent;
        expect(synced.map((thread) => thread.latestMessageId)).toEqual([
          "mmsg_a2",
          "mmsg_b1",
        ]);

        yield* store.applyThreadAction(viewer, "mthr_a", "markRead", at(101));
        yield* store.applyThreadAction(viewer, "mthr_b", "archive", at(101));
        const acted = yield* factsConsistent;
        expect(
          acted.map(({ hasUnread, inInbox }) => ({ hasUnread, inInbox }))
        ).toEqual([
          { hasUnread: false, inInbox: true },
          { hasUnread: false, inInbox: false },
        ]);

        yield* store.storeBodies(
          account,
          [
            {
              messageId: MailMessageId.make("mmsg_b1"),
              text: "Delivery failed",
              html: null,
              attachments: [],
              deliveryReport: true,
            },
          ],
          at(102)
        );
        const reported = yield* factsConsistent;
        expect(reported[1]?.latestInboundMessageId).toBe("mmsg_b2");

        const unpushed = yield* store.unpushedChanges(accountId, 10);
        yield* store.dropChanges(account, unpushed, at(103));
        yield* factsConsistent;

        yield* sync(
          [
            header("a1", "a", 1, ["UNREAD"]),
            header("a4", "a", 6, ["INBOX", "UNREAD"]),
          ],
          ["a2", "a3"]
        );
        const resynced = yield* factsConsistent;
        expect(resynced[0]).toMatchObject({
          messageCount: 2,
          latestMessageId: "mmsg_a4",
          latestInboundMessageId: "mmsg_a4",
        });

        yield* sync([], ["b1", "b2"]);
        const remaining = yield* factsConsistent;
        expect(remaining.map((thread) => thread.id)).toEqual(["mthr_a"]);
      })
  );
});
