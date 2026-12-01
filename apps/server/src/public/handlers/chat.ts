import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { delegate } from "../delegate";
import { paginate, paginateFrom, timeOf } from "../page";

export const PublicWorkspacesLive = HttpApiBuilder.group(
  PublicApi,
  "workspaces",
  (handlers) =>
    handlers
      .handle("list", ({ payload }) =>
        paginate(
          "workspaces.list",
          payload,
          {
            key: ({ workspace }) => [workspace.name, workspace.id],
            order: ["asc", "asc"],
          },
          (api) => api.chatWorkspaces.list()
        )
      )
      .handle("emoji", ({ payload }) =>
        paginate(
          "workspaces.emoji",
          payload,
          { key: (emoji) => [emoji.name], order: ["asc"] },
          (api) =>
            api.chatRead.emoji({ path: { workspaceId: payload.workspaceId } })
        )
      )
);

export const PublicConversationsLive = HttpApiBuilder.group(
  PublicApi,
  "conversations",
  (handlers) =>
    handlers
      .handle("list", ({ payload }) =>
        paginate(
          "conversations.list",
          payload,
          {
            key: (row) => [
              timeOf(row.activeAt ?? row.conversation.latestMessageAt),
              row.conversation.id,
            ],
            order: ["desc", "asc"],
          },
          (api) =>
            api.chatRead
              .sidebar({
                urlParams: {
                  workspaceId: payload.workspaceId,
                  scope: payload.scope,
                },
              })
              .pipe(Effect.map((sidebar) => sidebar.rows))
        )
      )
      .handle("get", ({ payload }) =>
        delegate((api) => api.chatRead.conversation({ path: payload }))
      )
      .handle("browse", ({ payload }) =>
        paginateFrom(
          "conversations.browse",
          payload,
          (api) =>
            api.chatChannels.directory({
              path: { workspaceId: payload.workspaceId },
              urlParams: { query: payload.query },
            }),
          (directory) => [directory.channels, {}]
        )
      )
      .handle("members", ({ payload }) =>
        paginateFrom(
          "conversations.members",
          payload,
          (api) =>
            api.chatChannels.members({
              path: { conversationId: payload.conversationId },
            }),
          (members) => [members.members, {}]
        )
      )
      .handle(
        "link",
        ({ payload: { conversationId, messageId, threadRootId } }) =>
          delegate((api) =>
            api.chatRead.conversationLink({
              path: { conversationId },
              urlParams: { message: messageId, thread: threadRootId },
            })
          )
      )
);
