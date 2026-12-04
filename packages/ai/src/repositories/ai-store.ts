import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { tracedQuery } from "@avazal/db-client/traced-query";
import {
  type ClassificationSource,
  DraftId,
  Tab,
} from "@avazal/schema/mail/ai";
import { draftSummary } from "@avazal/schema/mail/content/draft-summary";
import {
  type MailAccountId,
  type MailMessageId,
  toMailAccountId,
  toMailMessageId,
} from "@avazal/schema/mail/events";
import { parseAddress } from "@avazal/schema/mail/sending/recipient";
import type { Session } from "@avazal/schema/principal";
import { Context, Effect, Layer, Schema } from "effect";
import type { MailboxSortCounts } from "../domain/sort-progress";
import type { ThreadFacts } from "../domain/thread-rows";
import {
  type ClassificationWrite,
  writeClassification,
} from "./classifications/classification-writes";
import { storedSource } from "./classifications/stored-source";
import {
  knownContactThreads,
  type StoredFacts,
  type StoredMessage,
  storedFacts,
  threadMessages,
} from "./facts/message-facts";
import {
  inboxThreadFacts,
  oneThreadFacts,
  type ThreadFactsRow,
} from "./facts/thread-facts";
import { inboxMailboxes } from "./inbox-mailboxes";
import {
  markSwept,
  recentInbound,
  type SweepWindow,
  type SweptMessage,
  unclassifiedReady,
} from "./outbox/ready-sweep";

export interface LoadedFacts extends StoredFacts {
  readonly contactThreads: number;
}

export interface MailboxRow extends MailboxSortCounts {
  readonly email: string | null;
  readonly id: string;
  readonly statusReason: string | null;
}

export interface AiStoreShape {
  readonly classificationSource: (
    messageId: string
  ) => Effect.Effect<ClassificationSource | undefined>;
  readonly facts: (
    accountId: MailAccountId,
    messageId: MailMessageId
  ) => Effect.Effect<LoadedFacts | undefined>;
  readonly inboxThreads: (
    viewer: Session,
    sortSince: Date
  ) => Effect.Effect<readonly ThreadFacts[]>;
  readonly mailboxes: (
    viewer: Session,
    sortSince: Date
  ) => Effect.Effect<readonly MailboxRow[]>;
  readonly markSwept: (
    swept: readonly SweptMessage[],
    at: Date,
    expiredBefore: Date
  ) => Effect.Effect<void>;
  readonly recentInbound: (
    accountId: MailAccountId,
    since: Date
  ) => Effect.Effect<readonly MailMessageId[]>;
  readonly thread: (
    viewer: Session,
    threadId: string,
    sortSince: Date
  ) => Effect.Effect<ThreadFacts | undefined>;
  readonly threadMessages: (
    threadId: string
  ) => Effect.Effect<readonly StoredMessage[]>;
  readonly unclassifiedReady: (window: SweepWindow) => Effect.Effect<
    readonly (SweptMessage & {
      accountId: MailAccountId;
      messageId: MailMessageId;
    })[]
  >;
  readonly writeClassification: (
    write: ClassificationWrite
  ) => Effect.Effect<boolean>;
}

export class AiStore extends Context.Tag("@avazal/ai/AiStore")<
  AiStore,
  AiStoreShape
>() {}

const decodeTab = Schema.decodeUnknownSync(Tab);
const decodeDraftId = Schema.decodeUnknownSync(DraftId);

const draftOf = (row: ThreadFactsRow) =>
  row.draft_id === null || row.draft_status === null
    ? undefined
    : draftSummary(
        decodeDraftId(row.draft_id),
        row.draft_status,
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
  messageCount: Number(row.message_count),
  ownerSentLast: row.owner_sent_last,
  latestInboundTab:
    row.classified_tab === null ? null : decodeTab(row.classified_tab),
  sorting: row.sorting,
});

export const AiStoreLive = Layer.effect(
  AiStore,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const query = tracedQuery("AiStore");

    return AiStore.of({
      facts: (accountId, messageId) =>
        Effect.gen(function* () {
          const stored = yield* storedFacts(db, sealed, accountId, messageId);
          if (!stored) {
            return;
          }
          const contactThreads = yield* knownContactThreads(
            db,
            sealed,
            { accountId, organizationId: stored.organizationId },
            parseAddress(stored.message.fromAddress).email
          );
          return { ...stored, contactThreads };
        }).pipe(
          Effect.withSpan("AiStore.facts"),
          Effect.annotateLogs({ accountId, messageId })
        ),
      classificationSource: (messageId) =>
        query("classificationSource")(() => storedSource(db, messageId)).pipe(
          Effect.map(([row]) => row?.source),
          Effect.annotateLogs({ messageId })
        ),
      writeClassification: (write) =>
        query("writeClassification")(() => writeClassification(db, write)).pipe(
          Effect.annotateLogs({
            accountId: write.accountId,
            messageId: write.classification.messageId,
          })
        ),
      inboxThreads: (viewer, sortSince) =>
        inboxThreadFacts(db, sealed, viewer, sortSince).pipe(
          Effect.withSpan("AiStore.inboxThreads"),
          Effect.map((rows) => rows.map(toThreadFacts)),
          Effect.annotateLogs({ organizationId: viewer.organizationId })
        ),
      thread: (viewer, threadId, sortSince) =>
        oneThreadFacts(db, sealed, viewer, threadId, sortSince).pipe(
          Effect.map((row) => (row ? toThreadFacts(row) : undefined)),
          Effect.withSpan("AiStore.thread"),
          Effect.annotateLogs({ threadId })
        ),
      threadMessages: (threadId) =>
        threadMessages(db, sealed, threadId).pipe(
          Effect.withSpan("AiStore.threadMessages"),
          Effect.annotateLogs({ threadId })
        ),
      mailboxes: (viewer, sortSince) =>
        query("mailboxes")(() => inboxMailboxes(db, viewer, sortSince)).pipe(
          Effect.annotateLogs({ organizationId: viewer.organizationId })
        ),
      recentInbound: (accountId, since) =>
        query("recentInbound")(() => recentInbound(db, accountId, since)).pipe(
          Effect.map((rows) =>
            rows.map((row) => toMailMessageId(row.messageId))
          ),
          Effect.annotateLogs({ accountId })
        ),
      unclassifiedReady: (window) =>
        query("unclassifiedReady")(() => unclassifiedReady(db, window)).pipe(
          Effect.map((rows) =>
            rows.map((row) => ({
              ...row,
              accountId: toMailAccountId(row.accountId),
              messageId: toMailMessageId(row.messageId),
            }))
          )
        ),
      markSwept: (swept, at, expiredBefore) =>
        query("markSwept")(() => markSwept(db, swept, at, expiredBefore)),
    });
  })
);
