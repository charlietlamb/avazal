import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { tracedQuery } from "@avazal/db/traced-query";
import { MailMessages } from "@avazal/mail/repositories/sealing/sealed-tables";
import {
  DraftId,
  SenderOverride,
  SmartLabelId,
  StoredTab,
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
import type { StoredClassification } from "../domain/drafts/supersedes";
import type { SpamCandidateRow } from "../domain/labels/spam-rescue";
import type { MailboxSortCounts } from "../domain/sort-progress";
import type { ThreadFacts } from "../domain/thread-rows";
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
  type ThreadWindows,
  threadFactsIn,
} from "./facts/thread-facts";
import { inboxMailboxes } from "./inbox-mailboxes";
import {
  type ClassificationWrite,
  writeClassification,
} from "./labels/classification-writes";
import {
  accountOrganization,
  latestInboundFromSender,
  type OverrideWrite,
  overrideAction,
  writeOverride,
} from "./labels/sender-overrides";
import { spamCandidates } from "./labels/spam-candidates";
import { storedClassification } from "./labels/stored-classification";
import {
  recentInbound,
  type SweepWindow,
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
  readonly accountOrganization: (
    owner: Session,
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
    viewer: Session,
    windows: ThreadWindows
  ) => Effect.Effect<readonly ThreadFacts[]>;
  readonly latestInboundFromSender: (
    accountId: string,
    senderEmail: string
  ) => Effect.Effect<readonly MailMessageId[]>;
  readonly mailboxes: (
    viewer: Session,
    sortSince: Date
  ) => Effect.Effect<readonly MailboxRow[]>;
  readonly override: (
    accountId: string,
    senderEmail: string
  ) => Effect.Effect<SenderOverride | null>;
  readonly recentInbound: (
    accountId: MailAccountId,
    since: Date
  ) => Effect.Effect<readonly MailMessageId[]>;
  readonly spamCandidates: (
    viewer: Session,
    since: Date
  ) => Effect.Effect<readonly SpamCandidateRow[]>;
  readonly thread: (
    viewer: Session,
    threadId: string,
    sortSince: Date
  ) => Effect.Effect<ThreadFacts | undefined>;
  readonly threadMessages: (
    threadId: string
  ) => Effect.Effect<readonly StoredMessage[]>;
  readonly threadsIn: (
    viewer: Session,
    threadIds: readonly string[],
    sortSince: Date
  ) => Effect.Effect<readonly ThreadFacts[]>;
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
const decodeDraftId = Schema.decodeUnknownSync(DraftId);
const decodeLabelIds = Schema.decodeUnknownSync(Schema.Array(SmartLabelId));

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
  ownerSentLastAt:
    row.owner_sent_last_at === null ? null : new Date(row.owner_sent_last_at),
  latestInboundTab:
    row.classified_tab === null ? null : decodeTab(row.classified_tab),
  override:
    row.override_action === null ? null : decodeOverride(row.override_action),
  labels: decodeLabelIds(row.label_ids),
  sorting: row.sorting,
  typicalReplyHours: row.typical_reply_hours,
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
      classification: (messageId) =>
        query("classification")(() => storedClassification(db, messageId)).pipe(
          Effect.annotateLogs({ messageId })
        ),
      writeClassification: (write) =>
        query("writeClassification")(() => writeClassification(db, write)).pipe(
          Effect.annotateLogs({
            accountId: write.accountId,
            messageId: write.classification.messageId,
          })
        ),
      override: (accountId, senderEmail) =>
        overrideAction(db, sealed, accountId, senderEmail).pipe(
          Effect.withSpan("AiStore.override"),
          Effect.map((action) =>
            action === undefined ? null : decodeOverride(action)
          ),
          Effect.annotateLogs({ accountId })
        ),
      accountOrganization: (owner, accountId) =>
        query("accountOrganization")(() =>
          accountOrganization(db, owner, accountId)
        ).pipe(Effect.annotateLogs({ accountId })),
      writeOverride: (write) =>
        writeOverride(db, sealed, write).pipe(
          Effect.withSpan("AiStore.writeOverride"),
          Effect.annotateLogs({ accountId: write.accountId })
        ),
      latestInboundFromSender: (accountId, senderEmail) =>
        sealed.lookup(MailMessages, "fromLookup", accountId, senderEmail).pipe(
          Effect.flatMap((fromSender) =>
            query("latestInboundFromSender")(() =>
              latestInboundFromSender(db, fromSender, accountId)
            )
          ),
          Effect.map((ids) => ids.map((id) => toMailMessageId(id))),
          Effect.annotateLogs({ accountId })
        ),
      inboxThreads: (viewer, windows) =>
        inboxThreadFacts(db, sealed, viewer, windows).pipe(
          Effect.withSpan("AiStore.inboxThreads"),
          Effect.map((rows) => rows.map(toThreadFacts)),
          Effect.annotateLogs({ organizationId: viewer.organizationId })
        ),
      spamCandidates: (viewer, since) =>
        spamCandidates(db, sealed, viewer, since).pipe(
          Effect.withSpan("AiStore.spamCandidates"),
          Effect.annotateLogs({ organizationId: viewer.organizationId })
        ),
      threadsIn: (viewer, threadIds, sortSince) =>
        threadFactsIn(db, sealed, viewer, threadIds, sortSince).pipe(
          Effect.map((rows) => rows.map(toThreadFacts)),
          Effect.withSpan("AiStore.threadsIn"),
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
          Effect.map((ids) => ids.map((id) => toMailMessageId(id))),
          Effect.annotateLogs({ accountId })
        ),
      unclassifiedReady: (window) =>
        query("unclassifiedReady")(() => unclassifiedReady(db, window)).pipe(
          Effect.map((rows) =>
            rows.map((row) => ({
              accountId: toMailAccountId(row.accountId),
              messageId: toMailMessageId(row.messageId),
            }))
          )
        ),
    });
  })
);
