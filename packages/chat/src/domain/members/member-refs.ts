import type { SystemEvent } from "@avazal/schema/chat/messages/message";
import {
  BroadcastRange,
  mentionTargets,
} from "@avazal/schema/chat/messages/rich-text";
import { Schema } from "effect";
import type { ChatChange, IncomingMessage } from "../changes";

const isBroadcast = Schema.is(BroadcastRange);

const isMemberId = (id: string) => !(id.includes(":") || isBroadcast(id));

export const systemMembers = (event: SystemEvent | null): readonly string[] => {
  if (event === null) {
    return [];
  }
  switch (event._tag) {
    case "joined":
      return event.inviterId === null
        ? [event.memberId]
        : [event.memberId, event.inviterId];
    case "left":
      return [event.memberId];
    case "huddle":
      return event.memberIds;
    default:
      return [];
  }
};

const messageMembers = (message: IncomingMessage): readonly string[] => [
  ...(message.author._tag === "Member" ? [message.author.memberId] : []),
  ...(message.author._tag === "App" && message.author.memberId !== null
    ? [message.author.memberId]
    : []),
  ...mentionTargets(message.content),
  ...(message.thread?.replyMemberIds ?? []),
  ...systemMembers(message.system),
];

const changeMembers = (change: ChatChange): readonly string[] => {
  switch (change._tag) {
    case "MessageUpserted":
    case "MessageGlimpsed":
      return messageMembers(change.message);
    case "ReactionAdded":
    case "ConversationMemberSet":
      return [change.memberId];
    case "ReactionsReplaced":
      return change.reactions.flatMap((reaction) => reaction.memberIds);
    default:
      return [];
  }
};

export const referencedMemberIds = (
  changes: readonly ChatChange[]
): readonly string[] => [
  ...new Set(changes.flatMap(changeMembers).filter(isMemberId)),
];
