import { importable } from "@avazal/chat/repositories/db/importable";
import { Database } from "@avazal/db/client";
import {
  chatAccount,
  chatConversation,
  chatMembership,
  chatRateBudget,
  chatWorkspace,
} from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db-client/traced-query";
import type { ChatProviderId } from "@avazal/schema/chat/ids";
import {
  and,
  desc,
  eq,
  exists,
  gt,
  inArray,
  lt,
  notExists,
  notInArray,
  sql,
} from "drizzle-orm";
import { type Cause, Context, Duration, Effect, Layer } from "effect";
import { backfillPending } from "../backfill/backfill-store";
import { type Pruned, pruneExpired } from "../backfill/retention-prune";
import { workspacesDueForDnd } from "./dnd-refresh";

const ACTIVE_WITHIN = Duration.days(1);
const RECONCILE_CANDIDATES = 500;
const BUDGET_BACKED_UP_AFTER = Duration.minutes(2);
const CONNECTING_STALE_AFTER = Duration.minutes(2);
const BACKFILL_STALE_AFTER = Duration.minutes(5);

interface ActiveConversation {
  readonly conversationId: string;
  readonly externalId: string;
  readonly provider: ChatProviderId;
  readonly workspaceId: string;
}

type Providers = readonly ChatProviderId[];

export interface SweepStoreShape {
  readonly active: (
    now: number,
    providers: Providers
  ) => Effect.Effect<readonly ActiveConversation[]>;
  readonly backedUp: (now: number) => Effect.Effect<ReadonlySet<string>>;
  readonly dueDnd: (
    now: number,
    providers: Providers
  ) => Effect.Effect<readonly { readonly id: string }[]>;
  readonly prune: (
    now: number
  ) => Effect.Effect<Pruned, Cause.UnknownException>;
  readonly stalledBackfills: (
    now: number,
    providers: Providers,
    throttled: Providers
  ) => Effect.Effect<readonly { readonly id: string }[]>;
  readonly stuckConnecting: (
    now: number,
    providers: Providers
  ) => Effect.Effect<readonly { readonly id: string }[]>;
}

export class SweepStore extends Context.Tag("@avazal/chat-sync/SweepStore")<
  SweepStore,
  SweepStoreShape
>() {}

export const budgetKey = (provider: string, externalId: string) =>
  `${provider}:${externalId}`;

const before = (now: number, kept: Duration.Duration) =>
  new Date(now - Duration.toMillis(kept));

export const SweepStoreLive = Layer.effect(
  SweepStore,
  Effect.gen(function* () {
    const db = yield* Database;
    const traced = tracedQuery("SweepStore");

    const prune = (now: number) =>
      Effect.tryPromise(() => pruneExpired(db, now)).pipe(
        Effect.withSpan("SweepStore.prune")
      );

    const active = (now: number, providers: Providers) =>
      traced("active")(() =>
        db
          .select({
            workspaceId: chatConversation.workspaceId,
            conversationId: chatConversation.id,
            provider: chatWorkspace.provider,
            externalId: chatWorkspace.externalId,
          })
          .from(chatConversation)
          .innerJoin(
            chatWorkspace,
            eq(chatWorkspace.id, chatConversation.workspaceId)
          )
          .where(
            and(
              eq(chatWorkspace.status, "live"),
              inArray(chatWorkspace.provider, [...providers]),
              gt(chatConversation.latestMessageAt, before(now, ACTIVE_WITHIN)),
              importable
            )
          )
          .orderBy(desc(chatConversation.latestMessageAt))
          .limit(RECONCILE_CANDIDATES)
      );

    const backedUp = (now: number) =>
      traced("backedUp")(() =>
        db
          .selectDistinct({
            provider: chatRateBudget.provider,
            externalId: chatRateBudget.workspaceExternalId,
          })
          .from(chatRateBudget)
          .where(
            gt(
              chatRateBudget.nextAt,
              new Date(now + Duration.toMillis(BUDGET_BACKED_UP_AFTER))
            )
          )
      ).pipe(
        Effect.map(
          (rows): ReadonlySet<string> =>
            new Set(rows.map((row) => budgetKey(row.provider, row.externalId)))
        )
      );

    const stuckConnecting = (now: number, providers: Providers) =>
      traced("stuckConnecting")(() =>
        db
          .select({ id: chatWorkspace.id })
          .from(chatWorkspace)
          .where(
            and(
              eq(chatWorkspace.status, "connecting"),
              inArray(chatWorkspace.provider, [...providers]),
              lt(chatWorkspace.updatedAt, before(now, CONNECTING_STALE_AFTER))
            )
          )
      );

    const stalledBackfills = (
      now: number,
      providers: Providers,
      throttled: Providers
    ) =>
      traced("stalledBackfills")(() =>
        db
          .select({ id: chatWorkspace.id })
          .from(chatWorkspace)
          .where(
            and(
              eq(chatWorkspace.status, "live"),
              inArray(chatWorkspace.provider, [...providers]),
              exists(
                db
                  .select({ one: sql`1` })
                  .from(chatConversation)
                  .innerJoin(
                    chatMembership,
                    eq(chatMembership.conversationId, chatConversation.id)
                  )
                  .innerJoin(
                    chatAccount,
                    eq(chatAccount.id, chatMembership.accountId)
                  )
                  .where(
                    and(
                      eq(chatConversation.workspaceId, chatWorkspace.id),
                      backfillPending(
                        notInArray(chatWorkspace.provider, [...throttled])
                      )
                    )
                  )
              ),
              notExists(
                db
                  .select({ one: sql`1` })
                  .from(chatConversation)
                  .where(
                    and(
                      eq(chatConversation.workspaceId, chatWorkspace.id),
                      gt(
                        chatConversation.backfillProgressAt,
                        before(now, BACKFILL_STALE_AFTER)
                      )
                    )
                  )
              )
            )
          )
      );

    return SweepStore.of({
      active,
      backedUp,
      dueDnd: (now, providers) =>
        traced("dueDnd")(() =>
          workspacesDueForDnd(db, new Date(now), providers)
        ),
      prune,
      stalledBackfills,
      stuckConnecting,
    });
  })
);
