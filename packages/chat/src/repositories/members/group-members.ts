import { chatConversationMember } from "@avazal/db/schema";
import type { Conversation } from "@avazal/schema/chat/chat";
import { ExternalId } from "@avazal/schema/chat/ids";
import { inArray } from "drizzle-orm";
import { Effect } from "effect";
import type { Db } from "../db/tx";

export const groupMemberIds = (
  db: Db,
  conversations: readonly Conversation[]
): Effect.Effect<ReadonlyMap<string, readonly ExternalId[]>> =>
  Effect.gen(function* () {
    const groups = conversations.filter(({ kind }) => kind === "group");
    if (groups.length === 0) {
      return new Map();
    }
    const rows = yield* Effect.promise(() =>
      db
        .select({
          conversationId: chatConversationMember.conversationId,
          memberExternalId: chatConversationMember.memberExternalId,
        })
        .from(chatConversationMember)
        .where(
          inArray(
            chatConversationMember.conversationId,
            groups.map(({ id }) => id)
          )
        )
    );
    const byConversation = Map.groupBy(rows, (row) => row.conversationId);
    return new Map(
      groups.map(({ id }) => [
        id,
        (byConversation.get(id) ?? []).map((row) =>
          ExternalId.make(row.memberExternalId)
        ),
      ])
    );
  });
