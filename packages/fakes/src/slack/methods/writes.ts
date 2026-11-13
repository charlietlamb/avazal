import {
  jsonParam,
  type Params,
  requiredParam,
  SlackError,
  textParam,
} from "../http/params";
import {
  editedMessage,
  findMessage,
  removeMessage,
  replaceMessage,
} from "../messages/messages";
import {
  audienceOf,
  joinedConversation,
  nextTs,
  type SlackMessageJson,
} from "../workspace/workspace-state";
import {
  type Caller,
  type MethodContext,
  type MethodFamily,
  userMethod,
} from "./method";

export const blocksParam = (params: Params) => {
  const blocks = jsonParam(params, "blocks");
  return Array.isArray(blocks) && blocks.length > 0 ? blocks : undefined;
};

const ownedBy = (message: SlackMessageJson, caller: Caller) =>
  caller.appId === undefined
    ? message.user === caller.userId && message.bot_id === undefined
    : message.app_id === caller.appId;

const target = ({ state, params }: MethodContext, caller: Caller) => {
  const conversation = joinedConversation(
    state.workspace,
    requiredParam(params, "channel"),
    caller.userId
  );
  return { conversation, ts: requiredParam(params, "ts") };
};

const pin = (
  { state, params, now, emit }: MethodContext,
  caller: Caller,
  pinned: boolean
) => {
  const conversation = joinedConversation(
    state.workspace,
    requiredParam(params, "channel"),
    caller.userId
  );
  const ts = requiredParam(params, "timestamp");
  const message = findMessage(conversation, ts);
  const pinnedTo: unknown = message.pinned_to;
  const already = Array.isArray(pinnedTo) && pinnedTo.length > 0;
  if (pinned && already) {
    throw new SlackError({ code: "already_pinned" });
  }
  if (!(pinned || already)) {
    throw new SlackError({ code: "no_pin" });
  }
  const updated: SlackMessageJson = pinned
    ? { ...message, pinned_to: [conversation.id] }
    : { ...message, pinned_to: undefined };
  replaceMessage(conversation, ts, () => updated);
  emit({
    event: {
      type: pinned ? "pin_added" : "pin_removed",
      user: caller.userId,
      channel_id: conversation.id,
      item: {
        type: "message",
        channel: conversation.id,
        message: updated,
        created: Math.floor(now / 1000),
        created_by: caller.userId,
      },
      ...(pinned ? {} : { has_pins: false }),
      event_ts: nextTs(state.workspace, now),
    },
    userIds: audienceOf(state.workspace, conversation),
  });
  return {};
};

const permalinkOf = (
  domain: string,
  channel: string,
  message: SlackMessageJson
) => {
  const base = `https://${domain}.slack.com/archives/${channel}/p${message.ts.replace(".", "")}`;
  return message.thread_ts === undefined || message.thread_ts === message.ts
    ? base
    : `${base}?thread_ts=${message.thread_ts}&cid=${channel}`;
};

export const writeMethods: MethodFamily = {
  "chat.update": userMethod((context, caller) => {
    const { conversation, ts } = target(context, caller);
    if (!ownedBy(findMessage(conversation, ts), caller)) {
      throw new SlackError({ code: "cant_update_message" });
    }
    const blocks = blocksParam(context.params);
    const edited = editedMessage(context.state.workspace, context.now, {
      channel: conversation.id,
      ts,
      text: textParam(context.params, "text") ?? "",
      ...(blocks === undefined ? {} : { blocks }),
    });
    context.emit(edited.emitted);
    const { ts: _, ...message } = edited.message;
    return {
      channel: conversation.id,
      ts,
      text: edited.message.text,
      message,
    };
  }),
  "chat.delete": userMethod((context, caller) => {
    const { conversation, ts } = target(context, caller);
    if (!ownedBy(findMessage(conversation, ts), caller)) {
      throw new SlackError({ code: "cant_delete_message" });
    }
    context.emit(
      removeMessage(context.state.workspace, context.now, conversation.id, ts)
    );
    return { channel: conversation.id, ts };
  }),
  "chat.getPermalink": userMethod(({ state, params }, caller) => {
    const conversation = joinedConversation(
      state.workspace,
      requiredParam(params, "channel"),
      caller.userId
    );
    const message = findMessage(
      conversation,
      requiredParam(params, "message_ts")
    );
    return {
      channel: conversation.id,
      permalink: permalinkOf(
        state.workspace.team.domain,
        conversation.id,
        message
      ),
    };
  }),
  "pins.add": userMethod((context, caller) => pin(context, caller, true)),
  "pins.remove": userMethod((context, caller) => pin(context, caller, false)),
};
