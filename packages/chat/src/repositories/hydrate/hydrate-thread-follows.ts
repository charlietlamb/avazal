import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { chatConversation, chatThreadState } from "@avazal/db/schema";
import type { ChatAccountId, ExternalId } from "@avazal/schema/chat/ids";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import { Effect } from "effect";
import { messageKey } from "../../domain/messages/message-key";
import { keyed } from "../db/keyed";
import type { MessageRow } from "../db/rows";
import type { Db } from "../db/tx";
import { slackSidebarOf } from "../sidebar/sidebar-slack";

export const loadFollowing = (
  db: Db,
  sealed: typeof SealedTables.Service,
  accountId: ChatAccountId,
  rows: readonly MessageRow[],
  knownFollowAll?: readonly ExternalId[]
) =>
  Effect.gen(function* () {
    const roots = rows.flatMap((row) =>
      row.threadRootId === null
        ? []
        : [{ conversationId: row.conversationId, rootId: row.threadRootId }]
    );
    if (roots.length === 0) {
      return new Set<string>();
    }
    const followAll = new Set<string>(
      knownFollowAll ?? (yield* slackSidebarOf(db, sealed, accountId)).followAll
    );
    const found = yield* Effect.promise(() =>
      db
        .select({
          conversationId: chatConversation.id,
          externalId: chatConversation.externalId,
          kind: chatConversation.kind,
          rootId: chatThreadState.rootMessageId,
          following: chatThreadState.following,
          source: chatThreadState.source,
        })
        .from(chatConversation)
        .leftJoin(
          chatThreadState,
          and(
            eq(chatThreadState.conversationId, chatConversation.id),
            eq(chatThreadState.accountId, accountId),
            keyed(
              [chatThreadState.conversationId, chatThreadState.rootMessageId],
              roots.map((root) => [root.conversationId, root.rootId])
            )
          )
        )
        .where(
          and(
            inArray(chatConversation.id, [
              ...new Set(roots.map((root) => root.conversationId)),
            ]),
            or(
              eq(chatConversation.kind, "dm"),
              inArray(chatConversation.externalId, [...followAll]),
              sql`${chatThreadState.following} is not null`
            )
          )
        )
    );
    const defaults = new Set(
      found
        .filter((row) => row.kind === "dm" || followAll.has(row.externalId))
        .map((row) => row.conversationId)
    );
    const states = new Map(
      found.flatMap((row) =>
        row.rootId !== null &&
        (row.following === true || row.source === "provider")
          ? [
              [
                messageKey(row.conversationId, row.rootId),
                row.following === true,
              ] as const,
            ]
          : []
      )
    );
    const following = new Set<string>();
    for (const root of roots) {
      const key = messageKey(root.conversationId, root.rootId);
      if (states.get(key) ?? defaults.has(root.conversationId)) {
        following.add(key);
      }
    }
    return following;
  });
