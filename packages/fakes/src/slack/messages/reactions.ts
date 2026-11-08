import { SlackError } from "../http/params";
import {
  audienceOf,
  conversationOf,
  nextTs,
  type SlackMessageJson,
  type WorkspaceState,
} from "../workspace/workspace-state";
import { type FakeEvent, findMessage, replaceMessage } from "./messages";

export interface FakeReactionInput {
  readonly channel: string;
  readonly name: string;
  readonly ts: string;
  readonly url?: string;
  readonly user: string;
}

const reactionsAfter = (
  message: SlackMessageJson,
  input: FakeReactionInput,
  add: boolean
) => {
  const reactions = message.reactions ?? [];
  const existing = reactions.find((reaction) => reaction.name === input.name);
  const reacted = existing?.users.includes(input.user) ?? false;
  if (add && reacted) {
    throw new SlackError({ code: "already_reacted" });
  }
  if (!(add || reacted)) {
    throw new SlackError({ code: "no_reaction" });
  }
  if (existing === undefined) {
    return [
      ...reactions,
      {
        name: input.name,
        users: [input.user],
        count: 1,
        ...(input.url === undefined ? {} : { url: input.url }),
      },
    ];
  }
  const users = add
    ? [...existing.users, input.user]
    : existing.users.filter((user) => user !== input.user);
  return reactions
    .map((reaction) =>
      reaction === existing
        ? { ...reaction, users, count: users.length }
        : reaction
    )
    .filter((reaction) => reaction.count > 0);
};

export const changeReaction = (
  workspace: WorkspaceState,
  now: number,
  input: FakeReactionInput,
  add: boolean
): FakeEvent => {
  const conversation = conversationOf(workspace, input.channel);
  const message = findMessage(conversation, input.ts);
  const reactions = reactionsAfter(message, input, add);
  replaceMessage(conversation, input.ts, (current) => ({
    ...current,
    reactions: reactions.length === 0 ? undefined : reactions,
  }));
  return {
    event: {
      type: add ? "reaction_added" : "reaction_removed",
      user: input.user,
      reaction: input.name,
      item_user: message.user,
      item: { type: "message", channel: conversation.id, ts: input.ts },
      event_ts: nextTs(workspace, now),
    },
    userIds: audienceOf(workspace, conversation),
  };
};
