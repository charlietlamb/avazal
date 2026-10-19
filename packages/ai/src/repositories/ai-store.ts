import { Database } from "@avazal/db/client";
import { mailAccount } from "@avazal/db/schema";
import type { MailAccountId } from "@avazal/mail/account";
import type { MailMessageId } from "@avazal/mail/events";
import type { InboxMailbox } from "@avazal/schema/mail";
import {
  type DraftId,
  DraftStatus,
  SenderOverride,
  type SmartLabelId,
  StoredTab,
} from "@avazal/schema/mail-ai";
import { and, asc, eq, ne } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { parseAddress } from "../domain/address";
import { draftSummary } from "../domain/draft-text";
import type { StoredClassification } from "../domain/supersedes";
import type { ThreadFacts } from "../domain/thread-rows";
import {
  type ClassificationWrite,
  existingClassification,
  writeClassification,
} from "./classification-writes";
import {
  type StoredFacts,
  type StoredMessage,
  sentToCount,
  storedFacts,
  threadMessages,
} from "./message-facts";
import { type SweepWindow, unclassifiedReady } from "./ready-sweep";
import {
  accountOrganization,
  latestInboundFromSender,
  type OverrideWrite,
  overrideAction,
  writeOverride,
} from "./sender-overrides";
import {
  inboxThreadFacts,
  oneThreadFacts,
  type ThreadFactsRow,
} from "./thread-facts";

export interface LoadedFacts extends StoredFacts {
  readonly sentToSender: number;
}

export interface AiStoreShape {
  readonly accountOrganization: (
    organizationId: string,
    accountId: string
  ) => Effect.Effect<string | undefined>;
  readonly classification: (
    messageId: string
  ) => Effect.Effect<StoredClassification | undefined>;
  readonly facts: (
    accountId: MailAccountId,
    messageId: MailMessageId
  ) => Effect.Effect<LoadedFacts | undefined>;
  readonly inboxThreads: (
    organizationId: string,
    sentSince: Date
  ) => Effect.Effect<readonly ThreadFacts[]>;
  readonly latestInboundFromSender: (
    accountId: string,
    senderEmail: string
  ) => Effect.Effect<readonly MailMessageId[]>;
  readonly mailboxes: (
    organizationId: string
  ) => Effect.Effect<readonly InboxMailbox[]>;
  readonly override: (
    accountId: string,
    senderEmail: string
  ) => Effect.Effect<SenderOverride | null>;
  readonly thread: (
    organizationId: string,
    threadId: string
  ) => Effect.Effect<ThreadFacts | undefined>;
  readonly threadMessages: (
    threadId: string
  ) => Effect.Effect<readonly StoredMessage[]>;
  readonly unclassifiedReady: (
    window: SweepWindow
  ) => Effect.Effect<
    readonly { accountId: MailAccountId; messageId: MailMessageId }[]
  >;
  readonly writeClassification: (
    write: ClassificationWrite
  ) => Effect.Effect<boolean>;
  readonly writeOverride: (write: OverrideWrite) => Effect.Effect<void>;
}

export class AiStore extends Context.Tag("@avazal/ai/AiStore")<
  AiStore,
  AiStoreShape
>() {}

const decodeOverride = Schema.decodeUnknownSync(SenderOverride);
const decodeTab = Schema.decodeUnknownSync(StoredTab);
const decodeDraftStatus = Schema.decodeUnknownSync(DraftStatus);

const draftOf = (row: ThreadFactsRow) =>
  row.draft_id === null
    ? undefined
    : draftSummary(
        row.draft_id as DraftId,
        decodeDraftStatus(row.draft_status),
        row.draft_edited_body
      );

const toThreadFacts = (row: ThreadFactsRow): ThreadFacts => ({
  id: row.id,
  accountId: row.account_id,
  subject: row.subject,
  snippet: row.snippet,
  counterpart: row.counterpart_from,
  draft: draftOf(row),
  unread: row.unread,
  lastMessageAt: new Date(row.last_message_at),
  ownerSentLastAt:
    row.owner_sent_last_at === null ? null : new Date(row.owner_sent_last_at),
  latestInboundTab:
    row.classified_tab === null ? null : decodeTab(row.classified_tab),
  override:
    row.override_action === null ? null : decodeOverride(row.override_action),
  labels: row.label_ids as readonly SmartLabelId[],
});

export const AiStoreLive = Layer.effect(
  AiStore,
  Effect.gen(function* () {
    const db = yield* Database;
    const query = <A>(name: string, run: () => Promise<A>) =>
      Effect.promise(run).pipe(Effect.withSpan(`AiStore.${name}`));

    return AiStore.of({
      facts: (accountId, messageId) =>
        query("facts", async () => {
          const stored = await storedFacts(db, accountId, messageId);
          if (!stored) {
            return;
          }
          const sentToSender = await sentToCount(
            db,
            accountId,
            parseAddress(stored.message.fromAddress).email
          );
          return { ...stored, sentToSender };
        }).pipe(Effect.annotateLogs({ accountId, messageId })),
      classification: (messageId) =>
        query("classification", () =>
          existingClassification(db, messageId)
        ).pipe(Effect.annotateLogs({ messageId })),
      writeClassification: (write) =>
        query("writeClassification", () => writeClassification(db, write)).pipe(
          Effect.annotateLogs({
            accountId: write.accountId,
            messageId: write.classification.messageId,
          })
        ),
      override: (accountId, senderEmail) =>
        query("override", () =>
          overrideAction(db, accountId, senderEmail)
        ).pipe(
          Effect.map((action) =>
            action === undefined ? null : decodeOverride(action)
          ),
          Effect.annotateLogs({ accountId })
        ),
      accountOrganization: (organizationId, accountId) =>
        query("accountOrganization", () =>
          accountOrganization(db, organizationId, accountId)
        ).pipe(Effect.annotateLogs({ accountId })),
      writeOverride: (write) =>
        query("writeOverride", () => writeOverride(db, write)).pipe(
          Effect.annotateLogs({ accountId: write.accountId })
        ),
      latestInboundFromSender: (accountId, senderEmail) =>
        query("latestInboundFromSender", () =>
          latestInboundFromSender(db, accountId, senderEmail)
        ).pipe(
          Effect.map((ids) => ids.map((id) => id as MailMessageId)),
          Effect.annotateLogs({ accountId })
        ),
      inboxThreads: (organizationId, sentSince) =>
        query("inboxThreads", () =>
          inboxThreadFacts(db, organizationId, sentSince)
        ).pipe(
          Effect.map((rows) => rows.map(toThreadFacts)),
          Effect.annotateLogs({ organizationId })
        ),
      thread: (organizationId, threadId) =>
        query("thread", () =>
          oneThreadFacts(db, organizationId, threadId)
        ).pipe(
          Effect.map((row) => (row ? toThreadFacts(row) : undefined)),
          Effect.annotateLogs({ threadId })
        ),
      threadMessages: (threadId) =>
        query("threadMessages", () => threadMessages(db, threadId)).pipe(
          Effect.annotateLogs({ threadId })
        ),
      mailboxes: (organizationId) =>
        query("mailboxes", () =>
          db
            .select({
              id: mailAccount.id,
              email: mailAccount.email,
              status: mailAccount.status,
              statusReason: mailAccount.statusReason,
            })
            .from(mailAccount)
            .where(
              and(
                eq(mailAccount.organizationId, organizationId),
                ne(mailAccount.status, "Disconnected")
              )
            )
            .orderBy(asc(mailAccount.createdAt))
        ).pipe(Effect.annotateLogs({ organizationId })),
      unclassifiedReady: (window) =>
        query("unclassifiedReady", () => unclassifiedReady(db, window)).pipe(
          Effect.map((rows) =>
            rows.map((row) => ({
              accountId: row.accountId as MailAccountId,
              messageId: row.messageId as MailMessageId,
            }))
          )
        ),
    });
  })
);
