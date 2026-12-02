import {
  flagParam,
  jsonParam,
  type Params,
  requiredParam,
  SlackError,
  textParam,
} from "../http/params";
import {
  type FakePostInput,
  findMessage,
  postMessage,
  sentBefore,
} from "../messages/messages";
import { changeReaction } from "../messages/reactions";
import { answerMentions } from "../workspace/agents";
import { botEvents } from "../workspace/bot-events";
import { postComment } from "../workspace/file-comments";
import {
  joinedConversation,
  nextTs,
  visibleConversation,
  type WorkspaceState,
} from "../workspace/workspace-state";
import {
  type Caller,
  type MethodContext,
  type MethodFamily,
  userMethod,
} from "./method";
import { blocksParam } from "./writes";

const postsPublicly = (workspace: WorkspaceState, caller: Caller) =>
  caller.appId !== undefined && holds(workspace, caller, "chat:write.public");

const holds = (workspace: WorkspaceState, caller: Caller, scope: string) =>
  workspace.tokens.get(caller.token)?.scopes.includes(scope) ?? false;

const metadataOf = (params: Params) => {
  const metadata = jsonParam(params, "metadata");
  return typeof metadata === "object" && metadata !== null ? { metadata } : {};
};

const appAuthor = (
  workspace: WorkspaceState,
  caller: Caller & { readonly appId: string },
  params: Params
) => {
  const { appId, userId } = caller;
  const username = textParam(params, "username");
  const iconUrl = textParam(params, "icon_url");
  if (
    (username !== undefined || iconUrl !== undefined) &&
    !holds(workspace, caller, "chat:write.customize")
  ) {
    throw new SlackError({ code: "missing_scope" });
  }
  const icons = iconUrl === undefined ? {} : { image_48: iconUrl };
  return {
    bot_id: `B${appId.slice(1)}`,
    app_id: appId,
    bot_profile: {
      id: `B${appId.slice(1)}`,
      app_id: appId,
      name: username ?? "Fake App",
      icons,
      deleted: false,
    },
    ...(username === undefined ? {} : { username }),
    ...(iconUrl === undefined ? {} : { icons }),
    user: userId,
  };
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
    const comment = postComment(state.workspace, now, {
      channel: requiredParam(params, "channel"),
      clientMessageId: textParam(params, "client_msg_id"),
      text: textParam(params, "text") ?? "",
      threadTs: textParam(params, "thread_ts") ?? "",
      user: caller.userId,
    });
    if (comment !== undefined) {
      return {
        channel: requiredParam(params, "channel"),
        ts: comment.ts,
        message: comment,
      };
    }
    const conversation = postsPublicly(state.workspace, caller)
      ? visibleConversation(
          state.workspace,
          requiredParam(params, "channel"),
          caller.userId
        )
      : joinedConversation(
          state.workspace,
          requiredParam(params, "channel"),
          caller.userId
        );
    const text = textParam(params, "text") ?? "";
    const blocks = blocksParam(params);
    if (text === "" && blocks === undefined) {
      throw new SlackError({ code: "no_text" });
    }
    const clientMessageId = textParam(params, "client_msg_id");
    const earlier =
      clientMessageId === undefined || !state.harness.deduplicatePosts
        ? undefined
        : sentBefore(conversation, caller.userId, clientMessageId);
    if (earlier !== undefined) {
      return { channel: conversation.id, ts: earlier.ts, message: earlier };
    }
    const threadTs = textParam(params, "thread_ts");
    const input: FakePostInput = {
      channel: conversation.id,
      user: caller.userId,
      text,
      ...(blocks === undefined ? {} : { blocks }),
      ...(threadTs === undefined ? {} : { threadTs }),
      broadcast: flagParam(params, "reply_broadcast"),
      extra: {
        ...(caller.appId === undefined
          ? {}
          : appAuthor(
              state.workspace,
              { ...caller, appId: caller.appId },
              params
            )),
        ...metadataOf(params),
        ...(clientMessageId === undefined
          ? {}
          : { client_msg_id: clientMessageId }),
      },
    };
    const posted = postMessage(state.workspace, now, input);
    emit(posted.emitted);
    for (const event of botEvents(state.workspace, input, posted)) {
      emit(event);
    }
    for (const answer of answerMentions(state.workspace, now, input, posted)) {
      emit(answer.emitted);
    }
    return { channel: posted.channel, ts: posted.ts, message: posted.message };
  }),
  "chat.postEphemeral": userMethod(({ state, params, now }, caller) => {
    const conversation = joinedConversation(
      state.workspace,
      requiredParam(params, "channel"),
      caller.userId
    );
    if (!conversation.members.has(requiredParam(params, "user"))) {
      throw new SlackError({ code: "user_not_in_channel" });
    }
    return { message_ts: nextTs(state.workspace, now) };
  }),
  "reactions.add": userMethod((context, caller) =>
    reaction(context, caller, true)
  ),
  "reactions.remove": userMethod((context, caller) =>
    reaction(context, caller, false)
  ),
  "reactions.get": userMethod(({ state, params }, caller) => {
    const conversation = joinedConversation(
      state.workspace,
      requiredParam(params, "channel"),
      caller.userId
    );
    return {
      type: "message",
      channel: conversation.id,
      message: findMessage(conversation, requiredParam(params, "timestamp")),
    };
  }),
};
