import type { ChatChange } from "@avazal/chat/domain/changes";
import type { DecodedDelivery } from "@avazal/chat/ports/chat-provider-types";
import type { Announcement } from "@avazal/chat/ports/ingest-announcements";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { Array as Arr, Effect, Option } from "effect";
import type { SyncWorkspace } from "../sync-store";

type Place = Pick<SyncWorkspace, "id" | "organizationId">;

export type ConversationLookup = (
  externalId: ExternalId
) => Effect.Effect<Option.Option<ConversationId>>;

const announcementOf =
  (workspace: Place, lookup: ConversationLookup) =>
  (change: ChatChange): Effect.Effect<Option.Option<Announcement>> => {
    const place = {
      organizationId: workspace.organizationId,
      workspaceId: workspace.id,
    };
    switch (change._tag) {
      case "MessageUpserted":
        return change.message.system === null
          ? Effect.map(
              lookup(change.conversationId),
              Option.map(
                (conversationId): Announcement => ({
                  _tag: "Arrived",
                  ...place,
                  conversationId,
                  message: change.message,
                })
              )
            )
          : Effect.succeed(Option.none());
      case "ReactionAdded":
      case "ReactionRemoved":
        return Effect.map(
          lookup(change.conversationId),
          Option.map(
            (conversationId): Announcement => ({
              _tag: "Reacted",
              ...place,
              added: change._tag === "ReactionAdded",
              conversationId,
              emoji: change.emoji,
              memberExternalId: change.memberId,
              messageId: change.messageId,
            })
          )
        );
      default:
        return Effect.succeed(Option.none());
    }
  };

export const announcementsOf = (
  workspace: Place,
  delivery: Pick<DecodedDelivery, "appEvents" | "changes">,
  lookup: ConversationLookup
): Effect.Effect<readonly Announcement[]> =>
  Effect.forEach(delivery.changes, announcementOf(workspace, lookup)).pipe(
    Effect.map((found) => [
      ...Arr.getSomes(found),
      ...delivery.appEvents.map(
        (event): Announcement => ({
          _tag: "AppEvent",
          organizationId: workspace.organizationId,
          workspaceId: workspace.id,
          event,
        })
      ),
    ])
  );
