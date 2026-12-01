import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { delegate } from "../delegate";
import { paginateFrom } from "../page";

const MOST_MEMBERS = 1000;

export const PublicPeopleLive = HttpApiBuilder.group(
  PublicApi,
  "people",
  (handlers) =>
    handlers
      .handle("list", ({ payload }) =>
        paginateFrom(
          "people.list",
          payload,
          (api) =>
            api.chatPeople.members({
              path: { workspaceId: payload.workspaceId },
              urlParams: { query: payload.query, limit: MOST_MEMBERS },
            }),
          (members) => [members, {}]
        )
      )
      .handle("get", ({ payload }) =>
        delegate((api) => api.chatPeople.member({ path: payload }))
      )
);

export const PublicUsergroupsLive = HttpApiBuilder.group(
  PublicApi,
  "usergroups",
  (handlers) =>
    handlers.handle("list", ({ payload }) =>
      paginateFrom(
        "usergroups.list",
        payload,
        (api) =>
          api.chatPeople.usergroups({
            path: { workspaceId: payload.workspaceId },
          }),
        ({ usergroups, members }) => [usergroups, { members }]
      )
    )
);

export const PublicProfileLive = HttpApiBuilder.group(
  PublicApi,
  "profile",
  (handlers) =>
    handlers
      .handle("set_status", ({ payload: { workspaceId, ...status } }) =>
        delegate((api) =>
          api.chatPeople.setStatus({ path: { workspaceId }, payload: status })
        )
      )
      .handle("set_dnd", ({ payload: { workspaceId, ...dnd } }) =>
        delegate((api) =>
          api.chatPeople.setDnd({ path: { workspaceId }, payload: dnd })
        )
      )
      .handle("set_presence", ({ payload: { workspaceId, ...presence } }) =>
        delegate((api) =>
          api.chatPeople.setPresence({
            path: { workspaceId },
            payload: presence,
          })
        )
      )
      .handle("update", ({ payload: { workspaceId, ...profile } }) =>
        delegate((api) =>
          api.chatPeople.setProfile({ path: { workspaceId }, payload: profile })
        )
      )
);
