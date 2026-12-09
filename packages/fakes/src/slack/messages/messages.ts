import { slackConversationUrl } from "@avazal/search/text/slack";
import type { EventCallback } from "@avazal/slack/schemas/events/events";
import { SlackError } from "../http/params";
import {
  audienceOf,
  conversationOf,
  type FakeConversation,
  type JsonObject,
  nextSequence,
  nextTs,
  type SlackMessageJson,
  tsMicros,
  type WorkspaceState,
} from "../workspace/workspace-state";
import { channelTypeOf, richTextBlocks } from "./render";

export interface FakeEvent {
  readonly bot?: boolean;
  readonly event: (typeof EventCallback.Encoded)["event"];
  readonly userIds: readonly string[];
}

export interface FakePostInput {
  readonly blocks?: readonly unknown[];
  readonly broadcast?: boolean;
  readonly channel: string;
  readonly extra?: JsonObject;
  readonly text: string;
  readonly threadTs?: string;
  readonly ts?: string;
  readonly user: string;
}

export interface Posted {
  readonly channel: string;
  readonly emitted: FakeEvent;
  readonly message: SlackMessageJson;
  readonly ts: string;
}

export const replaceMessage = (
  conversation: FakeConversation,
  ts: string,
  update: (message: SlackMessageJson) => SlackMessageJson | undefined
) => {
  const apply = (list: readonly SlackMessageJson[]) =>
    list.flatMap((message) =>
      message.ts === ts ? (update(message) ?? []) : [message]
    );
  conversation.messages = apply(conversation.messages);
  for (const [root, list] of conversation.replies) {
    conversation.replies.set(root, apply(list));
  }
};

export const permalinkOf = (
  domain: string,
  channel: string,
  ts: string,
  thread?: string
) =>
  thread === undefined
    ? slackConversationUrl(domain, channel, ts)
    : `${slackConversationUrl(domain, channel, ts, thread)}&cid=${channel}`;

export const findMessage = (conversation: FakeConversation, ts: string) => {
  const message = [conversation.messages, ...conversation.replies.values()]
    .flat()
    .find((candidate) => candidate.ts === ts);
  if (message === undefined) {
    throw new SlackError({ code: "message_not_found" });
  }
  return message;
};

export const sentBefore = (
  conversation: FakeConversation,
  user: string,
  clientMessageId: string
) =>
  [conversation.messages, ...conversation.replies.values()]
    .flat()
    .find(
      (message) =>
        message.user === user && message.client_msg_id === clientMessageId
    );

export const threadRootOf = (conversation: FakeConversation, ts: string) => {
  const reply = [...conversation.replies.values()]
    .flat()
    .find((message) => message.ts === ts);
  const rootTs = reply?.thread_ts ?? ts;
  const root = conversation.messages.find((message) => message.ts === rootTs);
  if (root === undefined) {
    throw new SlackError({ code: "thread_not_found" });
  }
  return root;
};

const refreshRoot = (conversation: FakeConversation, rootTs: string) => {
  const replies = conversation.replies.get(rootTs) ?? [];
  const users = [
    ...new Set(replies.flatMap((reply) => reply.user ?? reply.bot_id ?? [])),
  ];
  replaceMessage(conversation, rootTs, (root) => ({
    ...root,
    thread_ts: rootTs,
    reply_count: replies.length,
    reply_users_count: users.length,
    latest_reply: replies.at(-1)?.ts ?? rootTs,
    reply_users: users.slice(0, 5),
    is_locked: false,
    subscribed: false,
  }));
};

const changed = (
  workspace: WorkspaceState,
  conversation: FakeConversation,
  event: FakeEvent["event"]
): FakeEvent => ({
  event: {
    ...event,
    channel: conversation.id,
    channel_type: channelTypeOf(conversation),
  },
  userIds: audienceOf(workspace, conversation),
});

const withoutBotProfile = (extra: JsonObject = {}): JsonObject =>
  Object.fromEntries(
    Object.entries(extra).filter(([key]) => key !== "bot_profile")
  );

export const postMessage = (
  workspace: WorkspaceState,
  now: number,
  input: FakePostInput
): Posted => {
  const conversation = conversationOf(workspace, input.channel);
  const root =
    input.threadTs === undefined
      ? undefined
      : threadRootOf(conversation, input.threadTs);
  const ts = input.ts ?? nextTs(workspace, now);
  const broadcast = root !== undefined && input.broadcast === true;
  const message: SlackMessageJson = {
    ...(broadcast ? withoutBotProfile(input.extra) : input.extra),
    user: input.user,
    type: "message",
    ts,
    text: input.text,
    team: workspace.users.get(input.user)?.team_id ?? workspace.team.id,
    blocks: input.blocks ?? richTextBlocks(input.text, nextSequence(workspace)),
    ...(root === undefined
      ? {}
      : { thread_ts: root.ts, parent_user_id: root.user }),
    ...(broadcast ? { subtype: "thread_broadcast", root } : {}),
  };
  if (root === undefined || broadcast) {
    conversation.messages = [...conversation.messages, message].toSorted(
      (left, right) => tsMicros(left.ts) - tsMicros(right.ts)
    );
  }
  if (root !== undefined) {
    const replies = conversation.replies.get(root.ts) ?? [];
    conversation.replies.set(root.ts, [...replies, message]);
    refreshRoot(conversation, root.ts);
  }
  return {
    channel: conversation.id,
    ts,
    message,
    emitted: changed(workspace, conversation, { ...message, event_ts: ts }),
  };
};

export const editMessage = (
  workspace: WorkspaceState,
  now: number,
  input: FakeEditInput
): FakeEvent => editedMessage(workspace, now, input).emitted;

export interface FakeEditInput {
  readonly blocks?: readonly unknown[];
  readonly channel: string;
  readonly text: string;
  readonly ts: string;
}

export const editedMessage = (
  workspace: WorkspaceState,
  now: number,
  input: FakeEditInput
): { readonly emitted: FakeEvent; readonly message: SlackMessageJson } => {
  const conversation = conversationOf(workspace, input.channel);
  const previous = findMessage(conversation, input.ts);
  const eventTs = nextTs(workspace, now);
  const message: SlackMessageJson = {
    ...previous,
    text: input.text,
    blocks: input.blocks ?? richTextBlocks(input.text, nextSequence(workspace)),
    ...(previous.bot_id === undefined
      ? { edited: { user: previous.user ?? "", ts: eventTs } }
      : {}),
  };
  replaceMessage(conversation, input.ts, () => message);
  return {
    message,
    emitted: changed(workspace, conversation, {
      type: "message",
      subtype: "message_changed",
      hidden: true,
      message,
      previous_message: previous,
      ts: eventTs,
      event_ts: eventTs,
    }),
  };
};

const tombstone = (message: SlackMessageJson): SlackMessageJson => ({
  ...message,
  subtype: "tombstone",
  user: "USLACKBOT",
  text: "This message was deleted.",
  hidden: true,
  blocks: [],
  reactions: undefined,
});

export const removeMessage = (
  workspace: WorkspaceState,
  now: number,
  channel: string,
  ts: string
): FakeEvent => {
  const conversation = conversationOf(workspace, channel);
  const previous = findMessage(conversation, ts);
  const eventTs = nextTs(workspace, now);
  const hasReplies = (conversation.replies.get(ts) ?? []).length > 0;
  replaceMessage(conversation, ts, (message) =>
    hasReplies ? tombstone(message) : undefined
  );
  if (previous.thread_ts !== undefined && previous.thread_ts !== ts) {
    refreshRoot(conversation, previous.thread_ts);
  }
  return changed(workspace, conversation, {
    type: "message",
    subtype: "message_deleted",
    hidden: true,
    deleted_ts: ts,
    previous_message: previous,
    ts: eventTs,
    event_ts: eventTs,
  });
};
