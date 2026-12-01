import type { ChatMessageRef } from "@avazal/schema/ambient/effects";
import type { TrackingView } from "@avazal/schema/assistant/tracking";
import type { AskTracking } from "@avazal/schema/public/asks";
import { messageId } from "@avazal/schema/public/ids";
import { objectUrl } from "@avazal/schema/refs/parsers/avazal";
import { Effect } from "effect";
import { expectTarget } from "../target";

export const askRefOf = (id: string) =>
  Effect.map(
    expectTarget(id, ["ChatMessage"], "a chat message id from asks_list"),
    (target): ChatMessageRef => ({
      conversationId: target.conversationId,
      messageId: target.messageId,
    })
  );

export const askItem = (
  conversationId: string,
  message: string,
  permalink?: string
) => ({
  id: messageId(conversationId, message),
  url:
    permalink ??
    objectUrl(conversationId as Parameters<typeof objectUrl>[0], message),
  source: "slack" as const,
});

export const trackingOf = ({
  ref,
  ...tracking
}: TrackingView): AskTracking => ({
  ...tracking,
  ...askItem(ref.conversationId, ref.id),
});
