import type { SealedTables } from "@avazal/crypto/sealed-tables";
import type { Database } from "@avazal/db/client";
import { chatConversation } from "@avazal/db/schema";
import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import type { ActivityPage, ActivityTab } from "@avazal/schema/chat-read-api";
import type { Session } from "@avazal/schema/principal";
import { inArray } from "drizzle-orm";
import { Effect, Option } from "effect";
import { messageKey } from "../domain/message-key";
import { activityHits } from "./activity";
import { titleGroups } from "./group-titles";
import { hydrateMessages, membersOf } from "./hydrate";
import { forViewer, openConversations } from "./read-viewer";
import { mentionTargetsFor, viewerIn } from "./viewer";

export const activityRead = (
  db: typeof Database.Service,
  sealed: typeof SealedTables.Service
) => {
  const conversationsOf = openConversations(sealed);

  const activity = (
    session: Session,
    workspaceId: ChatWorkspaceId,
    tab: ActivityTab
  ) =>
    forViewer("activity")(
      () => viewerIn(db, session, workspaceId),
      (viewer) =>
        Effect.gen(function* () {
          const targets = yield* Effect.promise(() =>
            mentionTargetsFor(db, viewer)
          );
          const { counts, hits } = yield* activityHits(
            db,
            viewer,
            targets,
            tab
          );
          const hydrated = yield* hydrateMessages(
            db,
            sealed,
            viewer.accountId,
            hits.map((entry) => entry.row)
          );
          const byKey = new Map(
            hydrated.map((item) => [
              messageKey(item.conversationId, item.id),
              item,
            ])
          );
          const conversationIds = [
            ...new Set(hits.map((entry) => entry.row.conversationId)),
          ];
          const conversations =
            conversationIds.length === 0
              ? []
              : yield* Effect.promise(() =>
                  db
                    .select()
                    .from(chatConversation)
                    .where(inArray(chatConversation.id, conversationIds))
                );
          return Option.some<ActivityPage>({
            counts,
            items: hits.flatMap((entry) => {
              const message = byKey.get(
                messageKey(entry.row.conversationId, entry.row.externalId)
              );
              return message === undefined
                ? []
                : [
                    {
                      kind: entry.kind,
                      at: entry.at,
                      message,
                      actorId: entry.actorId,
                      emoji: entry.emoji,
                    },
                  ];
            }),
            conversations: yield* titleGroups(
              db,
              sealed,
              viewer.memberId,
              yield* conversationsOf(conversations)
            ),
            members: yield* membersOf(
              db,
              sealed,
              workspaceId,
              hydrated,
              hits.flatMap((entry) =>
                entry.actorId === null ? [] : [entry.actorId]
              )
            ),
          });
        })
    );
  return activity;
};
