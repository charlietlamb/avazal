import {
  flagParam,
  listParam,
  type Params,
  pageOf,
  requiredParam,
  SlackError,
} from "../http/params";
import { postMessage } from "../messages/messages";
import { conversationJson } from "../messages/render";
import { changeMembership } from "../workspace/lifecycle";
import { addConversation } from "../workspace/setup";
import {
  conversationOf,
  type FakeConversation,
  isPublic,
  joinedConversation,
  nextSequence,
  visibleConversation,
  type WorkspaceState,
} from "../workspace/workspace-state";
import {
  type Caller,
  type MethodContext,
  type MethodFamily,
  userMethod,
} from "./method";

const CHANNEL_NAME = /^[a-z0-9][a-z0-9_-]{0,79}$/;

const validName = (workspace: WorkspaceState, name: string) => {
  if (!CHANNEL_NAME.test(name)) {
    throw new SlackError({ code: "invalid_name_specials" });
  }
  const taken = [...workspace.conversations.values()].some(
    (conversation) => conversation.name === name
  );
  if (taken) {
    throw new SlackError({ code: "name_taken" });
  }
  return name;
};

const rendered = (
  { state }: MethodContext,
  conversation: FakeConversation,
  caller: Caller
) => ({
  channel: conversationJson(
    conversation,
    state.workspace.team.id,
    caller.userId
  ),
});

const editable = (
  { state, params }: MethodContext,
  caller: Caller
): FakeConversation => {
  const conversation = joinedConversation(
    state.workspace,
    requiredParam(params, "channel"),
    caller.userId
  );
  if (conversation.archived) {
    throw new SlackError({ code: "is_archived" });
  }
  if (conversation.kind === "im" || conversation.kind === "mpim") {
    throw new SlackError({ code: "method_not_supported_for_channel_type" });
  }
  return conversation;
};

const membershipChange = (
  context: MethodContext,
  user: string,
  join: boolean
) => {
  const conversation = conversationOf(
    context.state.workspace,
    requiredParam(context.params, "channel")
  );
  context.emit(
    changeMembership(
      context.state.workspace,
      context.now,
      { channel: conversation.id, user },
      join
    )
  );
  return conversation;
};

const usersParam = (params: Params) => listParam(params, "users", "");

const announce = (
  context: MethodContext,
  conversation: FakeConversation,
  user: string,
  subtype: string,
  fields: Readonly<Record<string, string>>,
  text: string
) => {
  const prefix = conversation.kind === "public_channel" ? "channel" : "group";
  const posted = postMessage(context.state.workspace, context.now, {
    channel: conversation.id,
    user,
    text,
    blocks: [],
    extra: { subtype: `${prefix}_${subtype}`, ...fields },
  });
  context.emit(posted.emitted);
};

const conversationEvent = (
  context: MethodContext,
  conversation: FakeConversation,
  type: string,
  event: Readonly<Record<string, unknown>>
) =>
  context.emit({
    event: {
      type: `${conversation.kind === "public_channel" ? "channel" : "group"}_${type}`,
      ...event,
      event_ts: String(context.now / 1000),
    },
    userIds: [...conversation.members],
  });

const directMatch = (
  conversation: FakeConversation,
  members: ReadonlySet<string>
) =>
  (conversation.kind === "im" || conversation.kind === "mpim") &&
  conversation.members.size === members.size &&
  [...members].every((member) => conversation.members.has(member));

export const channelsMethods: MethodFamily = {
  "conversations.create": userMethod((context, caller) => {
    const { workspace } = context.state;
    const name = validName(workspace, requiredParam(context.params, "name"));
    const id = `C${String(nextSequence(workspace)).padStart(8, "0")}`;
    addConversation(workspace, context.now, {
      id,
      kind: flagParam(context.params, "is_private")
        ? "private_channel"
        : "public_channel",
      members: [caller.userId],
      name,
      creator: caller.userId,
    });
    return rendered(context, conversationOf(workspace, id), caller);
  }),
  "conversations.rename": userMethod((context, caller) => {
    const conversation = editable(context, caller);
    const oldName = conversation.name ?? "";
    conversation.name = validName(
      context.state.workspace,
      requiredParam(context.params, "name")
    );
    announce(
      context,
      conversation,
      caller.userId,
      "name",
      { old_name: oldName, name: conversation.name },
      `renamed the channel from "${oldName}" to "${conversation.name}"`
    );
    conversationEvent(context, conversation, "rename", {
      channel: { id: conversation.id, name: conversation.name },
    });
    return rendered(context, conversation, caller);
  }),
  "conversations.setTopic": userMethod((context, caller) => {
    const conversation = editable(context, caller);
    conversation.topic = requiredParam(context.params, "topic");
    announce(
      context,
      conversation,
      caller.userId,
      "topic",
      { topic: conversation.topic },
      `set the channel topic: ${conversation.topic}`
    );
    return rendered(context, conversation, caller);
  }),
  "conversations.setPurpose": userMethod((context, caller) => {
    const conversation = editable(context, caller);
    conversation.purpose = requiredParam(context.params, "purpose");
    announce(
      context,
      conversation,
      caller.userId,
      "purpose",
      { purpose: conversation.purpose },
      `set the channel description: ${conversation.purpose}`
    );
    return rendered(context, conversation, caller);
  }),
  "conversations.join": userMethod((context, caller) => {
    const conversation = visibleConversation(
      context.state.workspace,
      requiredParam(context.params, "channel"),
      caller.userId
    );
    if (!isPublic(conversation)) {
      throw new SlackError({ code: "method_not_supported_for_channel_type" });
    }
    if (conversation.archived) {
      throw new SlackError({ code: "is_archived" });
    }
    if (!conversation.members.has(caller.userId)) {
      membershipChange(context, caller.userId, true);
    }
    return rendered(context, conversation, caller);
  }),
  "conversations.leave": userMethod((context, caller) => {
    const conversation = joinedConversation(
      context.state.workspace,
      requiredParam(context.params, "channel"),
      caller.userId
    );
    if (conversation.isGeneral) {
      throw new SlackError({ code: "cant_leave_general" });
    }
    membershipChange(context, caller.userId, false);
    return {};
  }),
  "conversations.archive": userMethod((context, caller) => {
    const conversation = joinedConversation(
      context.state.workspace,
      requiredParam(context.params, "channel"),
      caller.userId
    );
    if (conversation.isGeneral) {
      throw new SlackError({ code: "cant_archive_general" });
    }
    if (conversation.archived) {
      throw new SlackError({ code: "already_archived" });
    }
    announce(context, conversation, caller.userId, "archive", {}, "archived");
    conversation.archived = true;
    conversationEvent(context, conversation, "archive", {
      channel: conversation.id,
      user: caller.userId,
    });
    return {};
  }),
  "conversations.unarchive": userMethod((context, caller) => {
    const conversation = visibleConversation(
      context.state.workspace,
      requiredParam(context.params, "channel"),
      caller.userId
    );
    if (!conversation.archived) {
      throw new SlackError({ code: "not_archived" });
    }
    conversation.archived = false;
    announce(
      context,
      conversation,
      caller.userId,
      "unarchive",
      {},
      "unarchived"
    );
    conversationEvent(context, conversation, "unarchive", {
      channel: conversation.id,
      user: caller.userId,
    });
    return {};
  }),
  "conversations.close": userMethod((context, caller) => {
    joinedConversation(
      context.state.workspace,
      requiredParam(context.params, "channel"),
      caller.userId
    );
    return {};
  }),
  "conversations.members": userMethod(({ state, params }, caller) => {
    const conversation = visibleConversation(
      state.workspace,
      requiredParam(params, "channel"),
      caller.userId
    );
    const page = pageOf([...conversation.members], (id) => id, params, 100);
    return {
      members: page.items,
      response_metadata: page.response_metadata,
    };
  }),
  "conversations.invite": userMethod((context, caller) => {
    const conversation = editable(context, caller);
    const users = usersParam(context.params);
    if (users.includes(caller.userId)) {
      throw new SlackError({ code: "cant_invite_self" });
    }
    for (const user of users) {
      if (!context.state.workspace.users.has(user)) {
        throw new SlackError({ code: "user_not_found" });
      }
      if (!conversation.members.has(user)) {
        membershipChange(context, user, true);
      }
    }
    return rendered(context, conversation, caller);
  }),
  "conversations.kick": userMethod((context, caller) => {
    const conversation = editable(context, caller);
    const user = requiredParam(context.params, "user");
    if (user === caller.userId) {
      throw new SlackError({ code: "cant_kick_self" });
    }
    if (!conversation.members.has(user)) {
      throw new SlackError({ code: "not_in_channel" });
    }
    membershipChange(context, user, false);
    return {};
  }),
  "conversations.open": userMethod((context, caller) => {
    const { workspace } = context.state;
    const others = usersParam(context.params);
    if (others.length === 0) {
      throw new SlackError({ code: "users_list_not_supplied" });
    }
    const members = new Set([caller.userId, ...others]);
    const existing = [...workspace.conversations.values()].find(
      (conversation) => directMatch(conversation, members)
    );
    if (existing !== undefined) {
      return { channel: { id: existing.id } };
    }
    const kind = members.size <= 2 ? "im" : "mpim";
    const id = `${kind === "im" ? "D" : "G"}${String(nextSequence(workspace)).padStart(8, "0")}`;
    addConversation(workspace, context.now, {
      id,
      kind,
      members: [...members],
      ...(kind === "mpim" ? { name: `mpdm-${[...members].join("--")}-1` } : {}),
    });
    return { channel: { id } };
  }),
};
