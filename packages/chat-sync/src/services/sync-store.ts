import { Database } from "@avazal/db/client";
import {
  chatAccount,
  chatConversation,
  chatDelivery,
  chatMembership,
  chatWorkspace,
} from "@avazal/db/schema";
import { HistoryDays, type WorkspaceStatus } from "@avazal/schema/chat";
import {
  ChatAccountId,
  ChatProviderId,
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import { and, asc, eq, inArray, isNull, ne } from "drizzle-orm";
import { Clock, Context, Effect, Layer, Option, Schema } from "effect";

const toWorkspaceId = Schema.decodeUnknownSync(ChatWorkspaceId);
const toAccountId = Schema.decodeUnknownSync(ChatAccountId);
const toConversationId = Schema.decodeUnknownSync(ConversationId);
const toProvider = Schema.decodeUnknownSync(ChatProviderId);
const decodeHistoryDays = Schema.decodeUnknownSync(HistoryDays);

export interface SyncWorkspace {
  readonly externalId: ExternalId;
  readonly historyDays: number | null;
  readonly id: ChatWorkspaceId;
  readonly organizationId: string;
  readonly provider: ChatProviderId;
  readonly retentionDays: number | null;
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
  readonly knownConversations: (
    workspaceId: ChatWorkspaceId,
    externalIds: readonly string[]
  ) => Effect.Effect<ReadonlySet<string>>;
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
    const query = <A>(run: () => Promise<A>) => Effect.promise(run);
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
        query(async () => {
          const [before] = await db
            .select({ historyDays: chatWorkspace.historyDays })
            .from(chatWorkspace)
            .where(eq(chatWorkspace.id, workspaceId));
          if (before === undefined) {
            return Option.none<HistoryDays>();
          }
          await db
            .update(chatWorkspace)
            .set({ historyDays })
            .where(eq(chatWorkspace.id, workspaceId));
          return Option.some(decodeHistoryDays(before.historyDays));
        }).pipe(Effect.withSpan("SyncStore.setHistoryDays")),
      workspace: (workspaceId) =>
        query(() =>
          db
            .select({
              id: chatWorkspace.id,
              organizationId: chatWorkspace.organizationId,
              provider: chatWorkspace.provider,
              externalId: chatWorkspace.externalId,
              retentionDays: chatWorkspace.retentionDays,
              historyDays: chatWorkspace.historyDays,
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
            }))
          )
        ),
      workspacesFor: (provider, externalId) =>
        query(() =>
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
        query(() =>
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
          : query(() =>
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
        query(() =>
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
          : query(() =>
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
        query(() =>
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
      accountConversations: (accountId) =>
        query(() =>
          memberConversations().where(
            and(eq(chatMembership.accountId, accountId), activeMembership)
          )
        ).pipe(Effect.map((rows) => rows.map(toSyncConversation))),
      recordDelivery: (provider, deliveryId) =>
        Effect.gen(function* () {
          const receivedAt = new Date(yield* Clock.currentTimeMillis);
          const inserted = yield* query(() =>
            db
              .insert(chatDelivery)
              .values({ provider, deliveryId, receivedAt })
              .onConflictDoNothing()
              .returning({ deliveryId: chatDelivery.deliveryId })
          );
          return inserted.length > 0;
        }),
      setStatus: (workspaceId, status, reason) =>
        Effect.gen(function* () {
          const updatedAt = new Date(yield* Clock.currentTimeMillis);
          yield* query(() =>
            db
              .update(chatWorkspace)
              .set({ status, statusReason: reason, updatedAt })
              .where(eq(chatWorkspace.id, workspaceId))
          );
        }),
    });
  })
);
