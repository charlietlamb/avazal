import {
  flagParam,
  listParam,
  type Params,
  pageOf,
  requiredParam,
  textParam,
} from "../http/params";
import { threadRootOf } from "../messages/messages";
import { conversationJson } from "../messages/render";
import { commentRoots, commentThread } from "../workspace/file-comments";
import {
  isPublic,
  joinedConversation,
  type SlackMessageJson,
  tsMicros,
  visibleConversation,
} from "../workspace/workspace-state";
import { type MethodFamily, userMethod } from "./method";

const NEVER_READ = "0000000000.000000";

const withinBounds = (params: Params) => {
  const inclusive = flagParam(params, "inclusive");
  const oldest = tsMicros(textParam(params, "oldest") ?? "0");
  const latestParam = textParam(params, "latest");
  const latest =
    latestParam === undefined
      ? Number.POSITIVE_INFINITY
      : tsMicros(latestParam);
  return (message: SlackMessageJson) => {
    const at = tsMicros(message.ts);
    return inclusive
      ? at >= oldest && at <= latest
      : at > oldest && at < latest;
  };
};

const messagePage = (
  messages: readonly SlackMessageJson[],
  params: Params,
  defaultLimit: number
) => {
  const page = pageOf(
    messages.filter(withinBounds(params)),
    (message) => message.ts,
    params,
    defaultLimit
  );
  return {
    messages: page.items,
    has_more: page.hasMore,
    ...(page.hasMore ? { response_metadata: page.response_metadata } : {}),
  };
};

export const conversationsMethods: MethodFamily = {
  "conversations.list": userMethod(({ state, params }, caller) => {
    const { conversations, team } = state.workspace;
    const types = listParam(params, "types", "public_channel");
    const excludeArchived = flagParam(params, "exclude_archived");
    const matching = [...conversations.values()].filter(
      (conversation) =>
        (isPublic(conversation) || conversation.members.has(caller.userId)) &&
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
      channels: page.items.map((conversation) => ({
        ...conversationJson(conversation, team.id, caller.userId),
        num_members: conversation.members.size,
      })),
      response_metadata: page.response_metadata,
    };
  }),
  "conversations.info": userMethod(({ state, params }, caller) => {
    const conversation = visibleConversation(
      state.workspace,
      requiredParam(params, "channel"),
      caller.userId
    );
    const member = conversation.members.has(caller.userId);
    return {
      channel: {
        ...conversationJson(
          conversation,
          state.workspace.team.id,
          caller.userId
        ),
        ...(member
          ? {
              last_read: conversation.lastRead.get(caller.userId) ?? NEVER_READ,
            }
          : {}),
        ...(flagParam(params, "include_num_members")
          ? { num_members: conversation.members.size }
          : {}),
      },
    };
  }),
  "conversations.history": userMethod(({ state, params }, caller) => {
    const roots = commentRoots(
      state.workspace,
      requiredParam(params, "channel")
    );
    if (roots !== undefined) {
      return messagePage(roots, params, 100);
    }
    const conversation = visibleConversation(
      state.workspace,
      requiredParam(params, "channel"),
      caller.userId
    );
    return messagePage([...conversation.messages].reverse(), params, 100);
  }),
  "conversations.replies": userMethod(({ state, params, now }, caller) => {
    const comments = commentThread(
      state.workspace,
      now,
      requiredParam(params, "channel"),
      requiredParam(params, "ts"),
      textParam(params, "content_snippet")
    );
    if (comments !== undefined) {
      return messagePage(comments, params, 1000);
    }
    const conversation = visibleConversation(
      state.workspace,
      requiredParam(params, "channel"),
      caller.userId
    );
    const root = threadRootOf(conversation, requiredParam(params, "ts"));
    const replies = conversation.replies.get(root.ts) ?? [];
    return messagePage([root, ...replies], params, 1000);
  }),
  "conversations.mark": userMethod(({ state, params }, caller) => {
    const conversation = joinedConversation(
      state.workspace,
      requiredParam(params, "channel"),
      caller.userId
    );
    conversation.lastRead.set(caller.userId, requiredParam(params, "ts"));
    return {};
  }),
};
