import { SealedTables } from "@avazal/crypto/sealed-tables";
import { sealedTablesAsync } from "@avazal/crypto/sealed-tables-async";
import { Database } from "@avazal/db/client";
import { type MailAccountId, toMailAccountId } from "@avazal/mail/account";
import { type MailMessageId, toMailMessageId } from "@avazal/mail/events";
import { MailMessages } from "@avazal/mail/sealed-tables";
import { RESCUE_WINDOW_DAYS, rescueCandidate } from "@avazal/mail/spam-rescue";
import {
  DraftId,
  SenderOverride,
  type SmartLabelId,
  StoredTab,
} from "@avazal/schema/mail-ai";
import type { Session } from "@avazal/schema/principal";
import { parseAddress } from "@avazal/schema/recipient";
import { Context, Effect, Layer, Schema } from "effect";
import { draftSummary } from "../domain/draft-text";
import type { MailboxSortCounts } from "../domain/sort-progress";
import type { StoredClassification } from "../domain/supersedes";
import type { ThreadFacts } from "../domain/thread-rows";
import {
  type ClassificationWrite,
  existingClassification,
  writeClassification,
} from "./classification-writes";
import { inboxMailboxes } from "./inbox-mailboxes";
import {
  knownContactThreads,
  type StoredFacts,
  type StoredMessage,
  storedFacts,
  threadMessages,
} from "./message-facts";
import {
  recentInbound,
  type SweepWindow,
  unclassifiedReady,
} from "./ready-sweep";
import {
  accountOrganization,
  latestInboundFromSender,
  type OverrideWrite,
  overrideAction,
  writeOverride,
} from "./sender-overrides";
import { spamCandidates } from "./spam-candidates";
import {
  inboxThreadFacts,
  oneThreadFacts,
  type ThreadFactsRow,
  type ThreadWindows,
  threadFactsIn,
} from "./thread-facts";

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
  readonly rescueThreads: (
    viewer: Session,
    now: Date,
    sortSince: Date
  ) => Effect.Effect<readonly ThreadFacts[]>;
  readonly thread: (
    viewer: Session,
    threadId: string,
    sortSince: Date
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
  ownerSentLastAt:
    row.owner_sent_last_at === null ? null : new Date(row.owner_sent_last_at),
  latestInboundTab:
    row.classified_tab === null ? null : decodeTab(row.classified_tab),
  override:
    row.override_action === null ? null : decodeOverride(row.override_action),
  labels: row.label_ids as readonly SmartLabelId[],
  sorting: row.sorting,
  typicalReplyHours: row.typical_reply_hours,
});

export const AiStoreLive = Layer.effect(
  AiStore,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const sealedAsync = yield* sealedTablesAsync;
    const query = <A>(name: string, run: () => Promise<A>) =>
      Effect.promise(run).pipe(Effect.withSpan(`AiStore.${name}`));

    return AiStore.of({
      facts: (accountId, messageId) =>
        Effect.gen(function* () {
          const stored = yield* storedFacts(db, sealed, accountId, messageId);
          if (!stored) {
            return;
          }
          const contactThreads = yield* Effect.promise(() =>
            knownContactThreads(
              db,
              sealedAsync,
              { accountId, organizationId: stored.organizationId },
              parseAddress(stored.message.fromAddress).email
            )
          );
          return { ...stored, contactThreads };
        }).pipe(
          Effect.withSpan("AiStore.facts"),
          Effect.annotateLogs({ accountId, messageId })
        ),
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
          overrideAction(db, sealedAsync, accountId, senderEmail)
        ).pipe(
          Effect.map((action) =>
            action === undefined ? null : decodeOverride(action)
          ),
          Effect.annotateLogs({ accountId })
        ),
      accountOrganization: (owner, accountId) =>
        query("accountOrganization", () =>
          accountOrganization(db, owner, accountId)
        ).pipe(Effect.annotateLogs({ accountId })),
      writeOverride: (write) =>
        query("writeOverride", () =>
          writeOverride(db, sealedAsync, write)
        ).pipe(Effect.annotateLogs({ accountId: write.accountId })),
      latestInboundFromSender: (accountId, senderEmail) =>
        sealed.lookup(MailMessages, "fromLookup", accountId, senderEmail).pipe(
          Effect.flatMap((fromSender) =>
            query("latestInboundFromSender", () =>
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
      rescueThreads: (viewer, now, sortSince) =>
        Effect.gen(function* () {
          const since = new Date(
            now.getTime() - RESCUE_WINDOW_DAYS * 86_400_000
          );
          const candidates = (yield* spamCandidates(
            db,
            sealed,
            viewer,
            since
          )).filter((row) =>
            rescueCandidate(
              {
                labels: row.labels,
                receivedAt: new Date(row.received_at),
                sender: row.sender,
              },
              { now, contacts: new Set(row.known ? [row.sender] : []) }
            )
          );
          return yield* threadFactsIn(
            db,
            sealed,
            viewer,
            candidates.map((row) => row.thread_id),
            sortSince
          );
        }).pipe(
          Effect.map((rows) => rows.map(toThreadFacts)),
          Effect.withSpan("AiStore.rescueThreads"),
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
        query("mailboxes", () => inboxMailboxes(db, viewer, sortSince)).pipe(
          Effect.annotateLogs({ organizationId: viewer.organizationId })
        ),
      recentInbound: (accountId, since) =>
        query("recentInbound", () => recentInbound(db, accountId, since)).pipe(
          Effect.map((ids) => ids.map((id) => toMailMessageId(id))),
          Effect.annotateLogs({ accountId })
        ),
      unclassifiedReady: (window) =>
        query("unclassifiedReady", () => unclassifiedReady(db, window)).pipe(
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
