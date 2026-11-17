import { importable } from "@avazal/chat/repositories/db/importable";
import { Database } from "@avazal/db/client";
import {
  chatAccount,
  chatConversation,
  chatMembership,
  chatMessage,
} from "@avazal/db/schema";
import {
  type ChatAccountId,
  type ChatWorkspaceId,
  type ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { ImportBackfill } from "@avazal/schema/chat/messages/import";
import { and, asc, desc, eq, isNotNull, isNull, or, sql } from "drizzle-orm";
import { Clock, Context, Duration, Effect, Layer, Option } from "effect";
import { backfillPhaseOf } from "../../domain/backfill-phase";
import { historyAllowed } from "../history-refusals";
import {
  activeMembership,
  type SyncConversation,
  toSyncConversation,
} from "../sync-store";

export interface BackfillItem {
  readonly before: Option.Option<ExternalId>;
  readonly conversation: SyncConversation;
}

export interface BackfillPage {
  readonly conversation: SyncConversation;
  readonly cutoff: boolean;
  readonly next: Option.Option<string>;
  readonly takeOver: boolean;
}

export interface BackfillPlanItem {
  readonly before: Option.Option<ExternalId>;
  readonly conversation: SyncConversation;
  readonly direct: boolean;
  readonly latest: Option.Option<ExternalId>;
  readonly phase: ImportBackfill;
  readonly progressAt: Option.Option<Date>;
}

export interface BackfillStoreShape {
  readonly heartbeat: (accountId: ChatAccountId) => Effect.Effect<void>;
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

const CLAIM_LIFETIME = Duration.minutes(10);

const movesBackward = (pageToken: string | null) =>
  and(
    isNull(chatConversation.backfillCompletedAt),
    pageToken === null
      ? undefined
      : or(
          isNull(chatConversation.backfillPageToken),
          sql`${pageToken}::numeric < ${chatConversation.backfillPageToken}::numeric`
        )
  );

const claimLive = (aliveSince: Date) => sql<boolean>`exists (
  select 1 from ${chatAccount} claimer
  where claimer.id = ${chatConversation.backfillClaimedBy}
    and claimer.import_seen_at > ${aliveSince}
)`;

const claimedByOther = (accountId: string, aliveSince: Date) =>
  sql`coalesce(${chatConversation.backfillClaimedBy} <> ${accountId} and ${claimLive(aliveSince)}, false)`;

const aliveSince = Effect.map(
  Clock.currentTimeMillis,
  (now) => new Date(now - Duration.toMillis(CLAIM_LIFETIME))
);

export const BackfillStoreLive = Layer.effect(
  BackfillStore,
  Effect.gen(function* () {
    const db = yield* Database;

    const candidates = (
      workspaceId: ChatWorkspaceId,
      only: Option.Option<ConversationId>,
      since: Date,
      account: Option.Option<ChatAccountId> = Option.none(),
      historyEligible?: ReturnType<typeof historyAllowed>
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
          pageToken: chatConversation.backfillPageToken,
          progressAt: chatConversation.backfillProgressAt,
          completedAt: chatConversation.backfillCompletedAt,
          claimedBy: chatConversation.backfillClaimedBy,
          claimLive: claimLive(since).as("claim_live"),
        })
        .from(chatConversation)
        .innerJoin(
          chatMembership,
          eq(chatMembership.conversationId, chatConversation.id)
        )
        .innerJoin(chatAccount, eq(chatAccount.id, chatMembership.accountId))
        .where(
          and(
            eq(chatConversation.workspaceId, workspaceId),
            activeMembership,
            importable,
            historyEligible,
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
      Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis;
        const since = new Date(now - Duration.toMillis(CLAIM_LIFETIME));
        return yield* Effect.promise(() =>
          nextFrom(
            candidates(
              workspaceId,
              only,
              since,
              Option.none(),
              historyAllowed(now)
            ),
            deep
          )
        );
      }).pipe(Effect.withSpan("BackfillStore.next"));

    const nextFrom = async (
      pool: ReturnType<typeof candidates>,
      deep: boolean
    ) => {
      const free = sql`not (${pool.claimLive} and ${pool.claimedBy} <> ${pool.accountId})`;
      const [fresh] = await db
        .select()
        .from(pool)
        .where(and(isNull(pool.progressAt), free))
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
        .where(and(isNull(pool.completedAt), isNotNull(pool.pageToken), free))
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
    };

    const plan = (workspaceId: ChatWorkspaceId, accountId: ChatAccountId) =>
      Effect.flatMap(aliveSince, (since) =>
        Effect.promise(() =>
          planFrom(
            candidates(
              workspaceId,
              Option.none(),
              since,
              Option.some(accountId)
            ),
            accountId
          )
        )
      ).pipe(Effect.withSpan("BackfillStore.plan"));

    const planFrom = async (
      pool: ReturnType<typeof candidates>,
      accountId: ChatAccountId
    ) => {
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
          claimedBy: pool.claimedBy,
          claimLive: pool.claimLive,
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
          phase: backfillPhaseOf({
            claimedElsewhere: row.claimLive && row.claimedBy !== accountId,
            completedAt: row.completedAt,
            progressAt: row.progressAt,
          }),
          before: Option.map(
            Option.fromNullable(row.pageToken),
            ExternalId.make
          ),
          latest: Option.map(Option.fromNullable(row.latest), ExternalId.make),
        })
      );
    };

    const record = (page: BackfillPage) =>
      Effect.gen(function* () {
        const now = new Date(yield* Clock.currentTimeMillis);
        const since = yield* aliveSince;
        const { accountId } = page.conversation;
        const finished = Option.isNone(page.next) || page.cutoff;
        const pageToken = Option.getOrNull(page.next);
        const conversation = eq(chatConversation.id, page.conversation.id);
        const cursor = {
          pageToken: chatConversation.backfillPageToken,
          completedAt: chatConversation.backfillCompletedAt,
          claimedElsewhere: claimedByOther(accountId, since).mapWith(Boolean),
        };
        const written = yield* Effect.promise(() =>
          db
            .update(chatConversation)
            .set({
              backfillPageToken: pageToken,
              backfillProgressAt: now,
              backfillCompletedAt: finished ? now : null,
              backfillClaimedBy: finished ? null : accountId,
            })
            .where(
              and(
                conversation,
                movesBackward(pageToken),
                page.takeOver
                  ? undefined
                  : sql`not ${claimedByOther(accountId, since)}`
              )
            )
            .returning(cursor)
        );
        const [current] =
          written.length > 0
            ? written
            : yield* Effect.promise(() =>
                db.select(cursor).from(chatConversation).where(conversation)
              );
        return current === undefined ||
          current.completedAt !== null ||
          current.claimedElsewhere
          ? Option.none<ExternalId>()
          : Option.map(Option.fromNullable(current.pageToken), ExternalId.make);
      }).pipe(Effect.withSpan("BackfillStore.record"));

    const reopen = (workspaceId: ChatWorkspaceId) =>
      Effect.promise(() =>
        db
          .update(chatConversation)
          .set({ backfillCompletedAt: null })
          .where(
            and(
              eq(chatConversation.workspaceId, workspaceId),
              isNotNull(chatConversation.backfillCompletedAt),
              isNotNull(chatConversation.backfillPageToken)
            )
          )
          .returning({ id: chatConversation.id })
      ).pipe(
        Effect.map((rows) => rows.length),
        Effect.withSpan("BackfillStore.reopen")
      );

    const reset = (workspaceId: ChatWorkspaceId) =>
      Effect.promise(() =>
        db.transaction(async (tx) => {
          await tx
            .update(chatConversation)
            .set({
              liveSince: null,
              backfillPageToken: null,
              backfillProgressAt: null,
              backfillCompletedAt: null,
              backfillClaimedBy: null,
              searchProgressAt: null,
              searchCompletedAt: null,
            })
            .where(eq(chatConversation.workspaceId, workspaceId));
          await tx
            .update(chatAccount)
            .set({ searchSeededAt: null })
            .where(eq(chatAccount.workspaceId, workspaceId));
        })
      ).pipe(Effect.asVoid, Effect.withSpan("BackfillStore.reset"));

    const heartbeat = (accountId: ChatAccountId) =>
      Effect.flatMap(Clock.currentTimeMillis, (millis) =>
        Effect.promise(() =>
          db
            .update(chatAccount)
            .set({ importSeenAt: new Date(millis) })
            .where(eq(chatAccount.id, accountId))
        )
      ).pipe(Effect.asVoid, Effect.withSpan("BackfillStore.heartbeat"));

    return BackfillStore.of({ heartbeat, next, plan, record, reopen, reset });
  })
);
