import { joinedMembership } from "@avazal/chat/membership";
import { tracedQuery } from "@avazal/chat/traced-query";
import { Database } from "@avazal/db/client";
import {
  chatAccount,
  chatConversation,
  chatDelivery,
  chatMembership,
  chatWorkspace,
} from "@avazal/db/schema";
import {
  type HistoryDays,
  ImportMode,
  StoredHistoryDays,
  WorkspaceStatus,
} from "@avazal/schema/chat";
import {
  ChatAccountId,
  ChatProviderId,
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import { and, asc, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { Clock, Context, Effect, Layer, Option, Schema } from "effect";

const toWorkspaceId = Schema.decodeUnknownSync(ChatWorkspaceId);
const toAccountId = Schema.decodeUnknownSync(ChatAccountId);
const toConversationId = Schema.decodeUnknownSync(ConversationId);
const toProvider = Schema.decodeUnknownSync(ChatProviderId);
const decodeHistoryDays = Schema.decodeUnknownSync(StoredHistoryDays);
const encodeHistoryDays = Schema.encodeSync(StoredHistoryDays);
const decodeStatus = Schema.decodeUnknownSync(WorkspaceStatus);
const decodeImportMode = Schema.decodeUnknownSync(ImportMode);

export const importable = sql<boolean>`(${chatConversation.importEnabled} or exists (
  select 1 from ${chatWorkspace}
  where ${chatWorkspace.id} = ${chatConversation.workspaceId}
    and ${chatWorkspace.importMode} = 'all'
))`;

export interface SyncWorkspace {
  readonly externalId: ExternalId;
  readonly historyDays: number;
  readonly id: ChatWorkspaceId;
  readonly importMode: ImportMode;
  readonly organizationId: string;
  readonly provider: ChatProviderId;
  readonly retentionDays: number | null;
  readonly status: WorkspaceStatus;
}

export interface SyncAccount {
  readonly id: ChatAccountId;
  readonly memberId: ExternalId;
}

export interface SyncConversation {
  readonly accountId: ChatAccountId;
  readonly externalId: ExternalId;
  readonly id: ConversationId;
  readonly workspaceId: ChatWorkspaceId;
}

const conversationColumns = {
  id: chatConversation.id,
  externalId: chatConversation.externalId,
  workspaceId: chatConversation.workspaceId,
  accountId: chatMembership.accountId,
};

export const toSyncConversation = (row: {
  readonly accountId: string;
  readonly externalId: string;
  readonly id: string;
  readonly workspaceId: string;
}): SyncConversation => ({
  id: toConversationId(row.id),
  externalId: ExternalId.make(row.externalId),
  workspaceId: toWorkspaceId(row.workspaceId),
  accountId: toAccountId(row.accountId),
});

export const activeMembership = and(
  isNull(chatMembership.leftAt),
  eq(chatAccount.status, "active")
);

export interface SyncStoreShape {
  readonly accountConversations: (
    accountId: ChatAccountId
  ) => Effect.Effect<readonly SyncConversation[]>;
  readonly accountsForMembers: (
    workspaceId: ChatWorkspaceId,
    memberIds: readonly ExternalId[]
  ) => Effect.Effect<readonly ChatAccountId[]>;
  readonly activeAccounts: (
    workspaceId: ChatWorkspaceId
  ) => Effect.Effect<readonly SyncAccount[]>;
  readonly conversation: (
    conversationId: ConversationId
  ) => Effect.Effect<Option.Option<SyncConversation>>;
  readonly conversationIdOf: (
    workspaceId: ChatWorkspaceId,
    externalId: ExternalId
  ) => Effect.Effect<Option.Option<ConversationId>>;
  readonly forgetDelivery: (
    provider: ChatProviderId,
    deliveryId: string
  ) => Effect.Effect<void>;
  readonly importable: (
    workspaceId: ChatWorkspaceId,
    externalId: ExternalId
  ) => Effect.Effect<boolean>;
  readonly joinedConversations: (
    accountId: ChatAccountId
  ) => Effect.Effect<readonly SyncConversation[]>;
  readonly knownConversations: (
    workspaceId: ChatWorkspaceId,
    externalIds: readonly string[]
  ) => Effect.Effect<ReadonlySet<string>>;
  readonly recentConversations: (
    accountId: ChatAccountId,
    limit: number
  ) => Effect.Effect<readonly SyncConversation[]>;
  readonly recordDelivery: (
    provider: ChatProviderId,
    deliveryId: string
  ) => Effect.Effect<boolean>;
  readonly setHistoryDays: (
    workspaceId: ChatWorkspaceId,
    historyDays: HistoryDays
  ) => Effect.Effect<Option.Option<HistoryDays>>;
  readonly setStatus: (
    workspaceId: ChatWorkspaceId,
    status: WorkspaceStatus,
    reason: string | null
  ) => Effect.Effect<void>;
  readonly workspace: (
    workspaceId: ChatWorkspaceId
  ) => Effect.Effect<Option.Option<SyncWorkspace>>;
  readonly workspacesFor: (
    provider: ChatProviderId,
    externalId: string
  ) => Effect.Effect<readonly ChatWorkspaceId[]>;
}

export class SyncStore extends Context.Tag("@avazal/chat-sync/SyncStore")<
  SyncStore,
  SyncStoreShape
>() {}

export const SyncStoreLive = Layer.effect(
  SyncStore,
  Effect.gen(function* () {
    const db = yield* Database;
    const traced = tracedQuery("SyncStore");
    const memberConversations = () =>
      db
        .select(conversationColumns)
        .from(chatConversation)
        .innerJoin(
          chatMembership,
          eq(chatMembership.conversationId, chatConversation.id)
        )
        .innerJoin(chatAccount, eq(chatAccount.id, chatMembership.accountId));

    return SyncStore.of({
      setHistoryDays: (workspaceId, historyDays) =>
        traced("setHistoryDays")(async () => {
          const [before] = await db
            .select({ historyDays: chatWorkspace.historyDays })
            .from(chatWorkspace)
            .where(eq(chatWorkspace.id, workspaceId));
          if (before === undefined) {
            return Option.none<HistoryDays>();
          }
          await db
            .update(chatWorkspace)
            .set({ historyDays: encodeHistoryDays(historyDays) })
            .where(eq(chatWorkspace.id, workspaceId));
          return Option.some(decodeHistoryDays(before.historyDays));
        }),
      workspace: (workspaceId) =>
        traced("workspace")(() =>
          db
            .select({
              id: chatWorkspace.id,
              organizationId: chatWorkspace.organizationId,
              provider: chatWorkspace.provider,
              externalId: chatWorkspace.externalId,
              retentionDays: chatWorkspace.retentionDays,
              historyDays: chatWorkspace.historyDays,
              importMode: chatWorkspace.importMode,
              status: chatWorkspace.status,
            })
            .from(chatWorkspace)
            .where(eq(chatWorkspace.id, workspaceId))
        ).pipe(
          Effect.map(([row]) =>
            Option.map(Option.fromNullable(row), (found) => ({
              ...found,
              id: toWorkspaceId(found.id),
              provider: toProvider(found.provider),
              externalId: ExternalId.make(found.externalId),
              status: decodeStatus(found.status),
              importMode: decodeImportMode(found.importMode),
            }))
          )
        ),
      workspacesFor: (provider, externalId) =>
        traced("workspacesFor")(() =>
          db
            .select({ id: chatWorkspace.id })
            .from(chatWorkspace)
            .where(
              and(
                eq(chatWorkspace.provider, provider),
                eq(chatWorkspace.externalId, externalId),
                ne(chatWorkspace.status, "disconnected")
              )
            )
        ).pipe(Effect.map((rows) => rows.map((row) => toWorkspaceId(row.id)))),
      activeAccounts: (workspaceId) =>
        traced("activeAccounts")(() =>
          db
            .select({
              id: chatAccount.id,
              memberId: chatAccount.memberExternalId,
            })
            .from(chatAccount)
            .where(
              and(
                eq(chatAccount.workspaceId, workspaceId),
                eq(chatAccount.status, "active")
              )
            )
            .orderBy(asc(chatAccount.createdAt))
        ).pipe(
          Effect.map((rows) =>
            rows.map((row) => ({
              id: toAccountId(row.id),
              memberId: ExternalId.make(row.memberId),
            }))
          )
        ),
      accountsForMembers: (workspaceId, memberIds) =>
        memberIds.length === 0
          ? Effect.succeed([])
          : traced("accountsForMembers")(() =>
              db
                .select({ id: chatAccount.id })
                .from(chatAccount)
                .where(
                  and(
                    eq(chatAccount.workspaceId, workspaceId),
                    inArray(chatAccount.memberExternalId, [...memberIds]),
                    ne(chatAccount.status, "revoked")
                  )
                )
            ).pipe(
              Effect.map((rows) => rows.map((row) => toAccountId(row.id)))
            ),
      conversationIdOf: (workspaceId, externalId) =>
        traced("conversationIdOf")(() =>
          db
            .select({ id: chatConversation.id })
            .from(chatConversation)
            .where(
              and(
                eq(chatConversation.workspaceId, workspaceId),
                eq(chatConversation.externalId, externalId)
              )
            )
            .limit(1)
        ).pipe(
          Effect.map(([row]) =>
            Option.map(Option.fromNullable(row), (found) =>
              toConversationId(found.id)
            )
          )
        ),
      knownConversations: (workspaceId, externalIds) =>
        externalIds.length === 0
          ? Effect.succeed(new Set<string>())
          : traced("knownConversations")(() =>
              db
                .select({ externalId: chatConversation.externalId })
                .from(chatConversation)
                .where(
                  and(
                    eq(chatConversation.workspaceId, workspaceId),
                    inArray(chatConversation.externalId, [...externalIds])
                  )
                )
            ).pipe(
              Effect.map((rows) => new Set(rows.map((row) => row.externalId)))
            ),
      conversation: (conversationId) =>
        traced("conversation")(() =>
          memberConversations()
            .where(
              and(eq(chatConversation.id, conversationId), activeMembership)
            )
            .limit(1)
        ).pipe(
          Effect.map(([row]) =>
            Option.map(Option.fromNullable(row), toSyncConversation)
          )
        ),
      importable: (workspaceId, externalId) =>
        traced("importable")(() =>
          db
            .select({ importable })
            .from(chatConversation)
            .where(
              and(
                eq(chatConversation.workspaceId, workspaceId),
                eq(chatConversation.externalId, externalId)
              )
            )
        ).pipe(
          Effect.map(([row]) => row?.importable === true),
          Effect.annotateLogs({ workspaceId, externalId })
        ),
      accountConversations: (accountId) =>
        traced("accountConversations")(() =>
          memberConversations().where(
            and(eq(chatMembership.accountId, accountId), activeMembership)
          )
        ).pipe(Effect.map((rows) => rows.map(toSyncConversation))),
      joinedConversations: (accountId) =>
        traced("joinedConversations")(() =>
          memberConversations().where(
            and(
              eq(chatMembership.accountId, accountId),
              joinedMembership,
              eq(chatAccount.status, "active")
            )
          )
        ).pipe(
          Effect.map((rows) => rows.map(toSyncConversation)),
          Effect.annotateLogs({ accountId })
        ),
      recordDelivery: (provider, deliveryId) =>
        Effect.gen(function* () {
          const receivedAt = new Date(yield* Clock.currentTimeMillis);
          const inserted = yield* traced("recordDelivery")(() =>
            db
              .insert(chatDelivery)
              .values({ provider, deliveryId, receivedAt })
              .onConflictDoNothing()
              .returning({ deliveryId: chatDelivery.deliveryId })
          );
          return inserted.length > 0;
        }),
      forgetDelivery: (provider, deliveryId) =>
        traced("forgetDelivery")(() =>
          db
            .delete(chatDelivery)
            .where(
              and(
                eq(chatDelivery.provider, provider),
                eq(chatDelivery.deliveryId, deliveryId)
              )
            )
        ).pipe(Effect.asVoid, Effect.annotateLogs({ deliveryId })),
      recentConversations: (accountId, limit) =>
        traced("recentConversations")(() =>
          memberConversations()
            .where(
              and(
                eq(chatMembership.accountId, accountId),
                activeMembership,
                importable
              )
            )
            .orderBy(
              sql`${chatConversation.latestMessageAt} desc nulls last`,
              desc(chatConversation.id)
            )
            .limit(limit)
        ).pipe(
          Effect.map((rows) => rows.map(toSyncConversation)),
          Effect.annotateLogs({ accountId })
        ),
      setStatus: (workspaceId, status, reason) =>
        Effect.gen(function* () {
          const updatedAt = new Date(yield* Clock.currentTimeMillis);
          yield* traced("setStatus")(() =>
            db
              .update(chatWorkspace)
              .set({ status, statusReason: reason, updatedAt })
              .where(eq(chatWorkspace.id, workspaceId))
          );
        }),
    });
  })
);
