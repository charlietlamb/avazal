import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { delegate } from "../delegate";
import { paginate, timeOf } from "../page";

export const PublicWorkspacesLive = HttpApiBuilder.group(
  PublicApi,
  "workspaces",
  (handlers) =>
    handlers.handle("list", ({ payload }) =>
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
);
