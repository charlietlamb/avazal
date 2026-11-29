import { AmbientQueue } from "@avazal/ambient/ports/ambient-queue";
import {
  type Announcement,
  type Arrived,
  IngestAnnouncements,
  type Reacted,
} from "@avazal/chat/ports/ingest-announcements";
import {
  type MessageArrival,
  MessageArrivals,
} from "@avazal/chat/ports/message-arrivals";
import {
  AppReplies,
  type HeardMessage,
} from "@avazal/chat-sync/services/surfaces/app-replies";
import { IdentityWakes } from "@avazal/chat-sync/services/surfaces/identity-wakes";
import { Array as Arr, Effect, Layer, Option } from "effect";
import { ReactionGate } from "../assistant/reaction-gate";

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

const isWake = ({ message }: Arrived) =>
  message.author._tag === "Member" && message.editedAt === null;

const heardOf = ({
  conversationId,
  message,
  organizationId,
  workspaceId,
}: Arrived): HeardMessage => ({
  conversationId,
  message,
  organizationId,
  workspaceId,
});

const isArrived = (announcement: Announcement): announcement is Arrived =>
  announcement._tag === "Arrived";

const isReacted = (announcement: Announcement): announcement is Reacted =>
  announcement._tag === "Reacted";

export const IngestAnnouncementsLive = Layer.effect(
  IngestAnnouncements,
  Effect.gen(function* () {
    const arrivals = yield* MessageArrivals;
    const replies = yield* AppReplies;
    const gate = yield* ReactionGate;
    const queue = yield* AmbientQueue;

    const announce = (announcements: readonly Announcement[]) => {
      const arrived = announcements.filter(isArrived);
      return Effect.all(
        [
          Effect.flatMap(
            gate.jobsOf(announcements.filter(isReacted)),
            (jobs) =>
              Arr.isNonEmptyReadonlyArray(jobs)
                ? Effect.orDie(queue.enqueue(jobs))
                : Effect.void
          ),
          Effect.forEach(
            arrived.filter(isAppReply),
            (reply) => replies.seen(heardOf(reply)),
            { discard: true }
          ),
          Effect.flatMap(
            Effect.serviceOption(IdentityWakes),
            Option.match({
              onNone: () => Effect.void,
              onSome: ({ heard }) =>
                Effect.forEach(
                  arrived.filter(isWake),
                  (wake) => heard(heardOf(wake)),
                  { discard: true }
                ),
            })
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
