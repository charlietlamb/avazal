import type { ConversationAction } from "@avazal/schema/chat/api/channels";
import type { ConversationId } from "@avazal/schema/chat/ids";
import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { delegate } from "../delegate";

const act =
  (action: ConversationAction) =>
  ({
    payload,
  }: {
    readonly payload: { readonly conversationId: ConversationId };
  }) =>
    delegate((api) =>
      api.chatChannels.act({
        path: { conversationId: payload.conversationId, action },
      })
    );

export const PublicChannelsLive = HttpApiBuilder.group(
  PublicApi,
  "channels",
  (handlers) =>
    handlers
      .handle("create", ({ payload: { workspaceId, ...channel } }) =>
        delegate((api) =>
          api.chatChannels.create({ path: { workspaceId }, payload: channel })
        )
      )
      .handle("update", ({ payload: { conversationId, ...update } }) =>
        delegate((api) =>
          api.chatChannels.update({ path: { conversationId }, payload: update })
        )
      )
      .handle("join", act("join"))
      .handle("leave", act("leave"))
      .handle("archive", act("archive"))
      .handle("unarchive", act("unarchive"))
      .handle("close", act("close"))
      .handle("invite", ({ payload: { conversationId, memberIds } }) =>
        delegate((api) =>
          api.chatChannels.invite({
            path: { conversationId },
            payload: { memberIds },
            headers: {},
          })
        )
      )
      .handle("remove_member", ({ payload }) =>
        delegate((api) => api.chatChannels.kick({ path: payload }))
      )
      .handle("open_dm", ({ payload: { workspaceId, memberIds } }) =>
        delegate((api) =>
          api.chatChannels.openDm({
            path: { workspaceId },
            payload: { memberIds },
          })
        )
      )
);
