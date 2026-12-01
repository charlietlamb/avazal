import type { ReadRequest } from "@avazal/schema/chat/api/realtime";
import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { delegate } from "../delegate";
import { contentOf, optionalContentOf } from "../message-context";

const markRead =
  (unread: boolean) =>
  ({ payload }: { readonly payload: Omit<ReadRequest, "unread"> }) =>
    delegate((api) => api.realtime.read({ payload: { ...payload, unread } }));

export const PublicMessageActionsLive = HttpApiBuilder.group(
  PublicApi,
  "messageActions",
  (handlers) =>
    handlers
      .handle("unreact", ({ payload }) =>
        delegate((api) => api.chatWrite.unreact({ path: payload }))
      )
      .handle("delete", ({ payload }) =>
        delegate((api) => api.chatWrite.remove({ path: payload }))
      )
      .handle("pin", ({ payload }) =>
        delegate((api) => api.chatWrite.pin({ path: payload }))
      )
      .handle("unpin", ({ payload }) =>
        delegate((api) => api.chatWrite.unpin({ path: payload }))
      )
      .handle(
        "forward",
        ({
          payload: { conversationId, messageId, toConversationId, ...note },
        }) =>
          delegate((api) =>
            api.chatWrite.forward({
              path: { conversationId, messageId },
              payload: {
                conversationId: toConversationId,
                note: optionalContentOf(note),
              },
            })
          )
      )
      .handle("mark_read", markRead(false))
      .handle("mark_unread", markRead(true))
      .handle(
        "schedule",
        ({
          payload: { conversationId, threadRootId, broadcast, sendAt, ...body },
        }) =>
          delegate((api) =>
            api.chatWrite.schedule({
              path: { conversationId },
              payload: {
                content: contentOf(body),
                threadRootId,
                broadcast: broadcast ?? false,
                fileIds: [],
                sendAt,
              },
              headers: {},
            })
          )
      )
      .handle("unschedule", ({ payload }) =>
        delegate((api) =>
          api.chatWrite.unschedule({ path: payload, headers: {} })
        )
      )
);
