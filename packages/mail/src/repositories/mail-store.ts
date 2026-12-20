import type { ThreadAction } from "@avazal/schema/mail/ai";
import type { StoredMailEvent } from "@avazal/schema/mail/api/events";
import type {
  MailAccountId,
  MailAccountStatus,
  MailMessageId,
} from "@avazal/schema/mail/events";
import type { Session } from "@avazal/schema/principal";
import { Context, Effect, Layer, type Option } from "effect";
import type { SyncCursor } from "../domain/cursor";
import type { ReconciledLabel } from "../domain/label-drift";
import type {
  LabelChange,
  ProviderMessage,
  ReceivedFile,
  SentMessage,
} from "../ports/mail-provider";
import { makeMessageBodies } from "./messages/message-bodies";
import { makeMessageLookups } from "./messages/message-lookups";
import type { AppliedAction } from "./messages/thread-actions";
import { makeApplyChanges } from "./sync/apply-changes";
import { makeEventFeed } from "./sync/event-feed";
import { makePendingChanges, type PendingChange } from "./sync/pending-changes";
import { makeSyncState } from "./sync/sync-state";

export interface AccountSyncState {
  readonly accountId: MailAccountId;
  readonly authAccountId: string | null;
  readonly backfillCompleted: boolean;
  readonly cursor: SyncCursor | undefined;
  readonly gmailGrantGeneration: string | null;
  readonly gmailGrantMissing: boolean;
  readonly organizationId: string;
  readonly status: MailAccountStatus;
  readonly updatedAt: Date;
}

export type SyncedEvents = "all" | "imported" | "none";

export interface ChangeBatch {
  readonly cursor: SyncCursor | undefined;
  readonly deleted: readonly string[];
  readonly gmailAdditions?: ReadonlyMap<string, string>;
  readonly headers: readonly ProviderMessage[];
  readonly relabeled: readonly LabelChange[];
  readonly synced: SyncedEvents;
}

export interface StoredMessageRef {
  readonly id: MailMessageId;
  readonly providerMessageId: string;
}

interface StaleBody {
  readonly accountId: MailAccountId;
  readonly messageId: MailMessageId;
}

interface FetchedBody {
  readonly attachments: readonly ReceivedFile[];
  readonly html: string | null;
  readonly messageId: MailMessageId;
  readonly text: string;
}

export interface MailStoreShape {
  readonly accountsWithUnpushed: (
    requestedBefore: Date
  ) => Effect.Effect<readonly MailAccountId[]>;
  readonly applyChanges: (
    account: AccountSyncState,
    batch: ChangeBatch,
    newIds: readonly { threadId: string; messageId: MailMessageId }[],
    now: Date
  ) => Effect.Effect<readonly StoredMessageRef[]>;
  readonly applyThreadAction: (
    viewer: Session,
    threadId: string,
    action: ThreadAction,
    now: Date
  ) => Effect.Effect<AppliedAction | undefined>;
  readonly backfillPageToken: (
    accountId: MailAccountId
  ) => Effect.Effect<string | null>;
  readonly clearPendingBodies: (
    accountId: MailAccountId,
    messageIds: readonly MailMessageId[]
  ) => Effect.Effect<void>;
  readonly dropChanges: (
    account: AccountSyncState,
    changes: readonly PendingChange[],
    now: Date
  ) => Effect.Effect<void>;
  readonly eventHeads: (
    viewer: Session
  ) => Effect.Effect<Readonly<Record<string, number>>>;
  readonly eventsAfter: (
    viewer: Session,
    accountId: string,
    after: number,
    limit: number
  ) => Effect.Effect<readonly StoredMailEvent[] | undefined>;
  readonly initCursor: (
    accountId: MailAccountId,
    cursor: SyncCursor
  ) => Effect.Effect<void>;
  readonly knownAddresses: (
    accountId: MailAccountId,
    addresses: readonly string[],
    before: Date
  ) => Effect.Effect<ReadonlySet<string>>;
  readonly labelledProviderIds: (
    accountId: MailAccountId,
    label: ReconciledLabel
  ) => Effect.Effect<ReadonlySet<string>>;
  readonly load: (
    accountId: MailAccountId
  ) => Effect.Effect<AccountSyncState | undefined>;
  readonly markPushed: (
    changes: readonly PendingChange[],
    now: Date
  ) => Effect.Effect<void>;
  readonly messageByRfc822Id: (
    accountId: MailAccountId,
    rfc822MessageId: string
  ) => Effect.Effect<Option.Option<MailMessageId>>;
  readonly messageRef: (
    viewer: Session,
    messageId: string
  ) => Effect.Effect<
    Option.Option<{
      readonly accountId: MailAccountId;
      readonly providerMessageId: string;
    }>
  >;
  readonly pendingBodies: (
    accountId: MailAccountId,
    limit: number
  ) => Effect.Effect<readonly MailMessageId[]>;
  readonly providerIds: (
    accountId: MailAccountId,
    messageIds: readonly MailMessageId[]
  ) => Effect.Effect<
    readonly { id: MailMessageId; providerMessageId: string }[]
  >;
  readonly pruneEvents: (createdBefore: Date) => Effect.Effect<void>;
  readonly prunePushed: (pushedBefore: Date) => Effect.Effect<void>;
  readonly recentProviderIds: (
    accountId: MailAccountId,
    after: Date
  ) => Effect.Effect<readonly string[]>;
  readonly sentByRfc822Id: (
    accountId: MailAccountId,
    rfc822MessageId: string
  ) => Effect.Effect<Option.Option<SentMessage>>;
  readonly setBackfill: (
    accountId: MailAccountId,
    progress: {
      readonly pageToken: string | null;
      readonly completed: boolean;
    },
    now: Date
  ) => Effect.Effect<void>;
  readonly setWatchExpiry: (
    accountId: MailAccountId,
    expiresAt: Date
  ) => Effect.Effect<void>;
  readonly staleBodies: (
    viewer: Session,
    threadId: string
  ) => Effect.Effect<readonly StaleBody[]>;
  readonly stalledBackfills: (
    idleSince: Date
  ) => Effect.Effect<readonly MailAccountId[]>;
  readonly storeBodies: (
    account: AccountSyncState,
    bodies: readonly FetchedBody[],
    now: Date
  ) => Effect.Effect<readonly MailMessageId[]>;
  readonly storedProviderIds: (
    accountId: MailAccountId,
    providerMessageIds: readonly string[]
  ) => Effect.Effect<ReadonlySet<string>>;
  readonly syncableAccounts: () => Effect.Effect<readonly MailAccountId[]>;
  readonly unpushedChanges: (
    accountId: MailAccountId,
    limit: number
  ) => Effect.Effect<readonly PendingChange[]>;
  readonly watchesDueBefore: (
    before: Date
  ) => Effect.Effect<readonly MailAccountId[]>;
  readonly withoutBodies: (
    accountId: MailAccountId,
    providerMessageIds: readonly string[]
  ) => Effect.Effect<readonly MailMessageId[]>;
}

export class MailStore extends Context.Tag("@avazal/mail/MailStore")<
  MailStore,
  MailStoreShape
>() {}

export const MailStoreLive = Layer.effect(
  MailStore,
  Effect.gen(function* () {
    return MailStore.of({
      ...(yield* makeSyncState),
      ...(yield* makeApplyChanges),
      ...(yield* makeMessageBodies),
      ...(yield* makeMessageLookups),
      ...(yield* makePendingChanges),
      ...(yield* makeEventFeed),
    });
  })
);
