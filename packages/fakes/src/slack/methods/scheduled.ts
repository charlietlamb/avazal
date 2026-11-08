import {
  flagParam,
  requiredParam,
  SlackError,
  textParam,
} from "../http/params";
import { joinedConversation, nextSequence } from "../workspace/workspace-state";
import { type MethodFamily, userMethod } from "./method";
import { blocksParam } from "./writes";

export const scheduledMethods: MethodFamily = {
  "chat.scheduleMessage": userMethod(({ state, params, now }, caller) => {
    const conversation = joinedConversation(
      state.workspace,
      requiredParam(params, "channel"),
      caller.userId
    );
    const postAt = Number(requiredParam(params, "post_at"));
    if (!Number.isFinite(postAt) || postAt * 1000 <= now) {
      throw new SlackError({ code: "time_in_past" });
    }
    const text = textParam(params, "text") ?? "";
    const blocks = blocksParam(params);
    if (text === "" && blocks === undefined) {
      throw new SlackError({ code: "no_text" });
    }
    const id = `Q0FAKE${String(nextSequence(state.workspace)).padStart(6, "0")}`;
    state.workspace.scheduled.set(id, {
      id,
      channel: conversation.id,
      user: caller.userId,
      postAt,
      createdAt: Math.floor(now / 1000),
      text,
      blocks,
      threadTs: textParam(params, "thread_ts"),
      broadcast: flagParam(params, "reply_broadcast"),
    });
    return {
      channel: conversation.id,
      scheduled_message_id: id,
      post_at: postAt,
      message: {
        type: "message",
        text,
        user: caller.userId,
        ...(blocks === undefined ? {} : { blocks }),
      },
    };
  }),
  "chat.scheduledMessages.list": userMethod(({ state, params }, caller) => {
    const channel = textParam(params, "channel");
    return {
      scheduled_messages: [...state.workspace.scheduled.values()]
        .filter(
          (entry) =>
            entry.user === caller.userId &&
            (channel === undefined || entry.channel === channel)
        )
        .sort((left, right) => left.postAt - right.postAt)
        .map((entry) => ({
          id: entry.id,
          channel_id: entry.channel,
          post_at: entry.postAt,
          date_created: entry.createdAt,
          text: entry.text,
        })),
      response_metadata: { next_cursor: "" },
    };
  }),
  "chat.deleteScheduledMessage": userMethod(({ state, params }, caller) => {
    const id = requiredParam(params, "scheduled_message_id");
    const entry = state.workspace.scheduled.get(id);
    if (
      entry === undefined ||
      entry.user !== caller.userId ||
      entry.channel !== requiredParam(params, "channel")
    ) {
      throw new SlackError({ code: "invalid_scheduled_message_id" });
    }
    state.workspace.scheduled.delete(id);
    return {};
  }),
};
