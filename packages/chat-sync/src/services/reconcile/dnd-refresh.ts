import type { ChatStore } from "@avazal/chat/repositories/chat-store";
import type { Database } from "@avazal/db/client";
import { chatAccount, chatPresence, chatWorkspace } from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db-client/traced-query";
import {
  type ChatProviderId,
  toAccountId,
  toExternalId,
} from "@avazal/schema/chat/ids";
import { and, eq, inArray, isNotNull, isNull, lte, or } from "drizzle-orm";
import { Clock, Duration, Effect, Option } from "effect";
import type { ProviderAccessShape } from "../connections/provider-access";
import type { SyncWorkspace } from "../sync-store";

type Db = typeof Database.Service;

const RECHECK_AFTER = Duration.minutes(30);

const accountsDue = (db: Db, now: Date) =>
  db
    .select({
      accountId: chatAccount.id,
      workspaceId: chatAccount.workspaceId,
      memberId: chatAccount.memberExternalId,
    })
    .from(chatAccount)
    .leftJoin(
      chatPresence,
      and(
        eq(chatPresence.workspaceId, chatAccount.workspaceId),
        eq(chatPresence.memberExternalId, chatAccount.memberExternalId)
      )
    )
    .where(
      and(
        eq(chatAccount.status, "active"),
        isNotNull(chatAccount.memberExternalId),
        or(
          lte(chatPresence.dndScheduleEnd, now),
          lte(chatPresence.dndUntil, now),
          isNull(chatPresence.dndScheduleObservedAt),
          lte(
            chatPresence.dndScheduleObservedAt,
            new Date(now.getTime() - Duration.toMillis(RECHECK_AFTER))
          )
        )
      )
    )
    .as("due_dnd");

export const workspacesDueForDnd = (
  db: Db,
  now: Date,
  providers: readonly ChatProviderId[]
) => {
  const due = accountsDue(db, now);
  return db
    .selectDistinct({ id: chatWorkspace.id })
    .from(chatWorkspace)
    .innerJoin(due, eq(chatWorkspace.id, due.workspaceId))
    .where(
      and(
        eq(chatWorkspace.status, "live"),
        eq(chatWorkspace.provider, "slack"),
        inArray(chatWorkspace.provider, [...providers])
      )
    );
};

export const refreshDnd = (
  db: Db,
  access: ProviderAccessShape,
  store: typeof ChatStore.Service,
  workspace: SyncWorkspace
) =>
  Effect.gen(function* () {
    if (workspace.status !== "live" || workspace.provider !== "slack") {
      return;
    }
    const now = new Date(yield* Clock.currentTimeMillis);
    const due = accountsDue(db, now);
    const accounts = yield* tracedQuery("DndRefresh")("accountsDue")(() =>
      db.select().from(due).where(eq(due.workspaceId, workspace.id))
    );
    yield* Effect.forEach(
      accounts,
      ({ accountId, memberId }) =>
        Effect.gen(function* () {
          if (memberId === null) {
            return;
          }
          const result = yield* access.asAccount(
            workspace,
            toAccountId(accountId),
            (session) =>
              session.ownDnd?.(toExternalId(memberId)) ?? Effect.succeed([])
          );
          if (Option.isSome(result) && result.value.length > 0) {
            yield* store.apply(workspace.id, result.value);
          }
        }).pipe(Effect.ignoreLogged),
      { discard: true }
    );
  }).pipe(
    Effect.withSpan("DndRefresh.refreshDnd"),
    Effect.annotateLogs({ workspaceId: workspace.id })
  );
