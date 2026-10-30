import { Database } from "@avazal/db/client";
import {
  chatAccount,
  chatConversation,
  chatMembership,
  chatMessage,
  chatSyncState,
} from "@avazal/db/schema";
import {
  type ChatAccountId,
  type ChatWorkspaceId,
  type ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import { and, asc, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { Clock, Context, Effect, Layer, Option } from "effect";
import {
  activeMembership,
  type SyncConversation,
  toSyncConversation,
} from "./sync-store";

const conversationResource = (conversationId: ConversationId) =>
  `conversation:${conversationId}`;

export interface BackfillItem {
  readonly before: Option.Option<ExternalId>;
  readonly conversation: SyncConversation;
}

export interface BackfillPage {
  readonly conversation: SyncConversation;
  readonly cutoff: boolean;
  readonly next: Option.Option<string>;
  readonly organizationId: string;
}

export interface BackfillPlanItem {
  readonly before: Option.Option<ExternalId>;
  readonly completed: boolean;
  readonly conversation: SyncConversation;
  readonly cut: boolean;
  readonly direct: boolean;
  readonly latest: Option.Option<ExternalId>;
  readonly progressAt: Option.Option<Date>;
}

export interface BackfillStoreShape {
  readonly next: (
    workspaceId: ChatWorkspaceId,
    only: Option.Option<ConversationId>,
    deep: boolean
  ) => Effect.Effect<Option.Option<BackfillItem>>;
  readonly plan: (
    workspaceId: ChatWorkspaceId,
    accountId: ChatAccountId
  ) => Effect.Effect<readonly BackfillPlanItem[]>;
  readonly record: (
    page: BackfillPage
  ) => Effect.Effect<Option.Option<ExternalId>>;
  readonly reopen: (workspaceId: ChatWorkspaceId) => Effect.Effect<number>;
  readonly reset: (workspaceId: ChatWorkspaceId) => Effect.Effect<void>;
}

export class BackfillStore extends Context.Tag(
  "@avazal/chat-sync/BackfillStore"
)<BackfillStore, BackfillStoreShape>() {}

const DIRECT_FIRST = sql`case when ${chatConversation.kind} in ('dm', 'group', 'self') then 0 else 1 end`;
const LATEST_TOP_LEVEL = sql<string | null>`(
  select max(${chatMessage.externalId}) from ${chatMessage}
  where ${chatMessage.conversationId} = ${chatConversation.id}
    and (${chatMessage.threadRootId} is null
      or ${chatMessage.threadRootId} = ${chatMessage.externalId}
      or ${chatMessage.isBroadcast})
)`;
const UNREAD_FIRST = sql`case when ${chatMembership.lastReadAt} is null or ${chatMembership.lastReadAt} < ${chatConversation.latestMessageAt} then 0 else 1 end`;

const movesBackward = sql`${chatSyncState.backfillCompletedAt} is null and (
  ${chatSyncState.backfillPageToken} is null
  or excluded.backfill_page_token is null
  or excluded.backfill_page_token::numeric < ${chatSyncState.backfillPageToken}::numeric
)`;

export const BackfillStoreLive = Layer.effect(
  BackfillStore,
  Effect.gen(function* () {
    const db = yield* Database;

    const candidates = (
      workspaceId: ChatWorkspaceId,
      only: Option.Option<ConversationId>,
      account: Option.Option<ChatAccountId> = Option.none()
    ) =>
      db
        .selectDistinctOn([chatConversation.id], {
          id: chatConversation.id,
          externalId: chatConversation.externalId,
          workspaceId: chatConversation.workspaceId,
          accountId: chatMembership.accountId,
          kindRank: DIRECT_FIRST.as("kind_rank"),
          unreadRank: UNREAD_FIRST.as("unread_rank"),
          latestMessageAt: chatConversation.latestMessageAt,
          pageToken: chatSyncState.backfillPageToken,
          progressAt: chatSyncState.backfillProgressAt,
          completedAt: chatSyncState.backfillCompletedAt,
        })
        .from(chatConversation)
        .innerJoin(
          chatMembership,
          eq(chatMembership.conversationId, chatConversation.id)
        )
        .innerJoin(chatAccount, eq(chatAccount.id, chatMembership.accountId))
        .leftJoin(
          chatSyncState,
          and(
            eq(chatSyncState.workspaceId, chatConversation.workspaceId),
            eq(
              chatSyncState.resource,
              sql`'conversation:' || ${chatConversation.id}`
            )
          )
        )
        .where(
          and(
            eq(chatConversation.workspaceId, workspaceId),
            activeMembership,
            Option.match(only, {
              onNone: () => undefined,
              onSome: (id) => eq(chatConversation.id, id),
            }),
            Option.match(account, {
              onNone: () => undefined,
              onSome: (id) => eq(chatMembership.accountId, id),
            })
          )
        )
        .as("candidates");

    const next = (
      workspaceId: ChatWorkspaceId,
      only: Option.Option<ConversationId>,
      deep: boolean
    ) =>
      Effect.promise(async () => {
        const pool = candidates(workspaceId, only);
        const [fresh] = await db
          .select()
          .from(pool)
          .where(isNull(pool.progressAt))
          .orderBy(
            asc(pool.unreadRank),
            asc(pool.kindRank),
            sql`${pool.latestMessageAt} desc nulls last`
          )
          .limit(1);
        if (fresh !== undefined) {
          return Option.some<BackfillItem>({
            conversation: toSyncConversation(fresh),
            before: Option.none(),
          });
        }
        if (!deep) {
          return Option.none<BackfillItem>();
        }
        const [older] = await db
          .select()
          .from(pool)
          .where(and(isNull(pool.completedAt), isNotNull(pool.pageToken)))
          .orderBy(
            asc(pool.unreadRank),
            asc(pool.kindRank),
            desc(pool.latestMessageAt)
          )
          .limit(1);
        return Option.map(
          Option.fromNullable(older),
          (row): BackfillItem => ({
            conversation: toSyncConversation(row),
            before: Option.map(
              Option.fromNullable(row.pageToken),
              ExternalId.make
            ),
          })
        );
      });

    const plan = (workspaceId: ChatWorkspaceId, accountId: ChatAccountId) =>
      Effect.promise(async () => {
        const pool = candidates(
          workspaceId,
          Option.none(),
          Option.some(accountId)
        );
        const rows = await db
          .select({
            id: pool.id,
            externalId: pool.externalId,
            workspaceId: pool.workspaceId,
            accountId: pool.accountId,
            kindRank: pool.kindRank,
            pageToken: pool.pageToken,
            progressAt: pool.progressAt,
            completedAt: pool.completedAt,
            latest: LATEST_TOP_LEVEL.as("latest"),
          })
          .from(pool)
          .innerJoin(chatConversation, eq(chatConversation.id, pool.id))
          .orderBy(
            asc(pool.unreadRank),
            asc(pool.kindRank),
            sql`${pool.latestMessageAt} desc nulls last`
          );
        return rows.map(
          (row): BackfillPlanItem => ({
            conversation: toSyncConversation(row),
            direct: row.kindRank === 0,
            progressAt: Option.fromNullable(row.progressAt),
            completed: row.completedAt !== null,
            cut: row.completedAt !== null && row.pageToken !== null,
            before: Option.map(
              Option.fromNullable(row.pageToken),
              ExternalId.make
            ),
            latest: Option.map(
              Option.fromNullable(row.latest),
              ExternalId.make
            ),
          })
        );
      }).pipe(Effect.withSpan("BackfillStore.plan"));

    const record = (page: BackfillPage) =>
      Effect.gen(function* () {
        const now = new Date(yield* Clock.currentTimeMillis);
        const columns = {
          backfillPageToken: Option.getOrNull(page.next),
          backfillProgressAt: now,
          backfillCompletedAt:
            Option.isNone(page.next) || page.cutoff ? now : null,
          updatedAt: now,
        };
        const resource = conversationResource(page.conversation.id);
        const cursor = {
          pageToken: chatSyncState.backfillPageToken,
          completedAt: chatSyncState.backfillCompletedAt,
        };
        const written = yield* Effect.promise(() =>
          db
            .insert(chatSyncState)
            .values({
              workspaceId: page.conversation.workspaceId,
              resource,
              organizationId: page.organizationId,
              ...columns,
            })
            .onConflictDoUpdate({
              target: [chatSyncState.workspaceId, chatSyncState.resource],
              set: columns,
              setWhere: movesBackward,
            })
            .returning(cursor)
        );
        const [current] =
          written.length > 0
            ? written
            : yield* Effect.promise(() =>
                db
                  .select(cursor)
                  .from(chatSyncState)
                  .where(
                    and(
                      eq(
                        chatSyncState.workspaceId,
                        page.conversation.workspaceId
                      ),
                      eq(chatSyncState.resource, resource)
                    )
                  )
              );
        return current === undefined || current.completedAt !== null
          ? Option.none<ExternalId>()
          : Option.map(Option.fromNullable(current.pageToken), ExternalId.make);
      }).pipe(Effect.withSpan("BackfillStore.record"));

    const reopen = (workspaceId: ChatWorkspaceId) =>
      Effect.flatMap(Clock.currentTimeMillis, (millis) =>
        Effect.promise(() =>
          db
            .update(chatSyncState)
            .set({ backfillCompletedAt: null, updatedAt: new Date(millis) })
            .where(
              and(
                eq(chatSyncState.workspaceId, workspaceId),
                sql`${chatSyncState.resource} like 'conversation:%'`,
                isNotNull(chatSyncState.backfillCompletedAt),
                isNotNull(chatSyncState.backfillPageToken)
              )
            )
            .returning({ resource: chatSyncState.resource })
        )
      ).pipe(
        Effect.map((rows) => rows.length),
        Effect.withSpan("BackfillStore.reopen")
      );

    const reset = (workspaceId: ChatWorkspaceId) =>
      Effect.promise(() =>
        db
          .delete(chatSyncState)
          .where(
            and(
              eq(chatSyncState.workspaceId, workspaceId),
              sql`(${chatSyncState.resource} like 'conversation:%' or ${chatSyncState.resource} like 'search:%')`
            )
          )
      ).pipe(Effect.asVoid);

    return BackfillStore.of({ next, plan, record, reopen, reset });
  })
);
