import { postMessage } from "../messages";
import {
  flagParam,
  jsonParam,
  type Params,
  requiredParam,
  SlackError,
  textParam,
} from "../params";
import { changeReaction } from "../reactions";
import { joinedConversation } from "../workspace-state";
import {
  type Caller,
  type MethodContext,
  type MethodFamily,
  userMethod,
} from "./method";

const blocksOf = (params: Params) => {
  const blocks = jsonParam(params, "blocks");
  return Array.isArray(blocks) && blocks.length > 0 ? blocks : undefined;
};

const reaction = (
  { state, params, now, emit }: MethodContext,
  caller: Caller,
  add: boolean
) => {
  const conversation = joinedConversation(
    state.workspace,
    requiredParam(params, "channel"),
    caller.userId
  );
  emit(
    changeReaction(
      state.workspace,
      now,
      {
        channel: conversation.id,
        ts: requiredParam(params, "timestamp"),
        name: requiredParam(params, "name").replaceAll(":", ""),
        user: caller.userId,
      },
      add
    )
  );
  return {};
};

export const chatMethods: MethodFamily = {
  "chat.postMessage": userMethod(({ state, params, now, emit }, caller) => {
    const conversation = joinedConversation(
      state.workspace,
      requiredParam(params, "channel"),
      caller.userId
    );
    const text = textParam(params, "text") ?? "";
    const blocks = blocksOf(params);
    if (text === "" && blocks === undefined) {
      throw new SlackError("no_text");
    }
    const threadTs = textParam(params, "thread_ts");
    const posted = postMessage(state.workspace, now, {
      channel: conversation.id,
      user: caller.userId,
      text,
      ...(blocks === undefined ? {} : { blocks }),
      ...(threadTs === undefined ? {} : { threadTs }),
      broadcast: flagParam(params, "reply_broadcast"),
    });
    emit(posted.emitted);
    return { channel: posted.channel, ts: posted.ts, message: posted.message };
  }),
  "reactions.add": userMethod((context, caller) =>
    reaction(context, caller, true)
  ),
  "reactions.remove": userMethod((context, caller) =>
    reaction(context, caller, false)
  ),
};
