import {
  flagParam,
  listParam,
  pageOf,
  requiredParam,
  SlackError,
  textParam,
} from "../http/params";
import { conversationJson } from "../messages/render";
import { liveTokenHolders, presenceOf } from "../workspace/workspace-state";
import { type MethodFamily, userMethod } from "./method";

export const usersMethods: MethodFamily = {
  "users.info": userMethod(({ state, params }) => {
    const user = state.workspace.users.get(requiredParam(params, "user"));
    if (user === undefined) {
      throw new SlackError({ code: "user_not_found" });
    }
    return { user };
  }),
  "users.list": userMethod(({ state, params, now }) => {
    const page = pageOf(
      [...state.workspace.users.values()].filter(
        (user) => user.team_id === state.workspace.team.id
      ),
      (user) => user.id,
      params,
      0
    );
    return {
      members: page.items,
      cache_ts: Math.floor(now / 1000),
      response_metadata: page.response_metadata,
    };
  }),
  "users.conversations": userMethod(({ state, params }, caller) => {
    const { conversations, team } = state.workspace;
    const userId = textParam(params, "user") ?? caller.userId;
    const types = listParam(params, "types", "public_channel");
    const excludeArchived = flagParam(params, "exclude_archived");
    const matching = [...conversations.values()].filter(
      (conversation) =>
        conversation.members.has(userId) &&
        types.includes(conversation.kind) &&
        !(excludeArchived && conversation.archived)
    );
    const page = pageOf(
      matching,
      (conversation) => conversation.id,
      params,
      100
    );
    return {
      channels: page.items.map((conversation) =>
        conversationJson(conversation, team.id, caller.userId)
      ),
      response_metadata: page.response_metadata,
    };
  }),
  "users.getPresence": userMethod(({ state, params }, caller) => {
    const userId = textParam(params, "user") ?? caller.userId;
    const online = liveTokenHolders(state.workspace).has(userId);
    const { away, clients } = presenceOf(state.workspace, userId);
    const presence = online && !away ? "active" : "away";
    if (userId !== caller.userId) {
      return { presence };
    }
    return {
      presence,
      online,
      auto_away: false,
      manual_away: away,
      connection_count: clients,
    };
  }),
};
