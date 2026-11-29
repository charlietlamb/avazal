import {
  type Announcement,
  type Arrived,
  IngestAnnouncements,
} from "@avazal/chat/ports/ingest-announcements";
import {
  type MessageArrival,
  MessageArrivals,
} from "@avazal/chat/ports/message-arrivals";
import { AppReplies } from "@avazal/chat-sync/services/surfaces/app-replies";
import { Array as Arr, Effect, Layer } from "effect";

const arrivalOf = ({
  conversationId,
  message,
  organizationId,
}: Arrived): MessageArrival => ({
  conversationId,
  messageId: message.id,
  organizationId,
  ...(message.editedAt === null
    ? {}
    : { editedAt: message.editedAt.getTime() }),
});

const isAppReply = ({ message }: Arrived) =>
  message.author._tag === "App" && message.thread !== null;

const isArrived = (announcement: Announcement): announcement is Arrived =>
  announcement._tag === "Arrived";

export const IngestAnnouncementsLive = Layer.effect(
  IngestAnnouncements,
  Effect.gen(function* () {
    const arrivals = yield* MessageArrivals;
    const replies = yield* AppReplies;

    const announce = (announcements: readonly Announcement[]) => {
      const arrived = announcements.filter(isArrived);
      return Effect.all(
        [
          Effect.forEach(
            arrived.filter(isAppReply),
            ({ conversationId, message, organizationId, workspaceId }) =>
              replies.seen({
                conversationId,
                message,
                organizationId,
                workspaceId,
              }),
            { discard: true }
          ),
          Arr.isNonEmptyReadonlyArray(arrived)
            ? arrivals.arrived(arrived.map(arrivalOf))
            : Effect.void,
        ],
        { discard: true }
      ).pipe(Effect.withSpan("IngestAnnouncements.announce"));
    };

    return IngestAnnouncements.of({ announce });
  })
);
