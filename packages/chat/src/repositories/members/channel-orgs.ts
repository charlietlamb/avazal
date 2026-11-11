import { chatConversationMember, chatMember } from "@avazal/db/schema";
import type { Conversation } from "@avazal/schema/chat/chat";
import { ExternalId } from "@avazal/schema/chat/ids";
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { Effect } from "effect";
import type { Db } from "../db/tx";

/** Distinct member orgs of each Slack Connect channel; the client drops the home org. */
export const channelOrgIds = (
  db: Db,
  conversations: readonly Conversation[]
): Effect.Effect<ReadonlyMap<string, readonly ExternalId[]>> =>
  Effect.gen(function* () {
    const shared = conversations.filter(
      ({ kind, shared: state }) =>
        state === "external" && (kind === "channel" || kind === "private")
    );
    if (shared.length === 0) {
      return new Map();
    }
    const rows = yield* Effect.promise(() =>
      db
        .selectDistinct({
          conversationId: chatConversationMember.conversationId,
          orgExternalId: chatMember.orgExternalId,
        })
        .from(chatConversationMember)
        .innerJoin(
          chatMember,
          and(
            eq(chatMember.workspaceId, chatConversationMember.workspaceId),
            eq(chatMember.externalId, chatConversationMember.memberExternalId)
          )
        )
        .where(
          and(
            inArray(
              chatConversationMember.conversationId,
              shared.map(({ id }) => id)
            ),
            isNotNull(chatMember.orgExternalId)
          )
        )
    );
    const byConversation = Map.groupBy(rows, (row) => row.conversationId);
    return new Map(
      shared.map(({ id }) => [
        id,
        (byConversation.get(id) ?? []).flatMap((row) =>
          row.orgExternalId === null ? [] : [ExternalId.make(row.orgExternalId)]
        ),
      ])
    );
  });
