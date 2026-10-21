import { SecretBox } from "@avazal/auth/secret-box";
import { Database } from "@avazal/db/client";
import {
  googleSyncState,
  mailAccount,
  mailClassification,
  mailEvent,
} from "@avazal/db/schema";
import { MailAccountId } from "@avazal/mail/account";
import { MailMessageId } from "@avazal/mail/events";
import { MailStore } from "@avazal/mail/mail-store";
import { seedOrganization } from "@avazal/testing/fixtures";
import { asc, eq } from "drizzle-orm";
import { Effect } from "effect";

const EPOCH = new Date(0);

export const seedAccount = (slug: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const { organizationId, userId } = yield* seedOrganization(slug);
    const accountId = MailAccountId.make(`macc_${slug}`);
    yield* Effect.promise(async () => {
      await db.insert(mailAccount).values({
        id: accountId,
        organizationId,
        userId,
        provider: "gmail",
        email: "owner@acme.test",
        status: "Live",
        createdAt: EPOCH,
        updatedAt: EPOCH,
      });
      await db
        .insert(googleSyncState)
        .values({ accountId, organizationId, updatedAt: EPOCH });
    });
    return { accountId, organizationId, userId };
  });

export interface Delivery {
  readonly bodyFetched?: boolean;
  readonly cc?: string;
  readonly from: string;
  readonly headers?: Readonly<Record<string, string>>;
  readonly id: string;
  readonly labelIds?: readonly string[];
  readonly minutesAgo?: number;
  readonly subject: string;
  readonly text: string;
  readonly threadId: string;
  readonly to?: string;
}

export const deliver = (accountId: MailAccountId, delivery: Delivery) =>
  Effect.gen(function* () {
    const store = yield* MailStore;
    const box = yield* SecretBox;
    const account = yield* store.load(accountId);
    if (!account) {
      return yield* Effect.die("account missing");
    }
    const messageId = MailMessageId.make(`mmsg_${delivery.id}`);
    const at = new Date(Date.now() - (delivery.minutesAgo ?? 10) * 60_000);
    yield* store.applyChanges(
      account,
      {
        headers: [
          {
            providerMessageId: delivery.id,
            providerThreadId: delivery.threadId,
            from: delivery.from,
            to: delivery.to ?? "Olive Owner <owner@acme.test>",
            cc: delivery.cc ?? "",
            headers: delivery.headers ?? {},
            labelIds: delivery.labelIds ?? ["INBOX", "UNREAD"],
            subject: delivery.subject,
            snippet: delivery.text.slice(0, 80),
            internalDate: at,
            folder: "inbox",
            unread: true,
            starred: false,
          },
        ],
        deleted: [],
        cursor: undefined,
        synced: delivery.bodyFetched === false ? "none" : "all",
      },
      [{ threadId: `mthr_${delivery.threadId}`, messageId }],
      at
    );
    if (delivery.bodyFetched === false) {
      return messageId;
    }
    yield* store.storeBodies(
      account,
      [
        {
          messageId,
          sealedText: yield* Effect.orDie(box.seal(delivery.text)),
          sealedHtml: null,
          deliveryReport: false,
          attachments: [],
        },
      ],
      at
    );
    return messageId;
  });

export const classificationOf = (messageId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({
          tab: mailClassification.tab,
          source: mailClassification.source,
          fromPerson: mailClassification.fromPerson,
          needsReply: mailClassification.needsReply,
          model: mailClassification.model,
        })
        .from(mailClassification)
        .where(eq(mailClassification.messageId, messageId))
    )
  );

export const eventsOf = (accountId: MailAccountId) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({
          seq: mailEvent.seq,
          type: mailEvent.type,
          payload: mailEvent.payload,
        })
        .from(mailEvent)
        .where(eq(mailEvent.accountId, accountId))
        .orderBy(asc(mailEvent.seq))
    )
  );
