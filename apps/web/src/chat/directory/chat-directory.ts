import type { SidebarRow } from "@avazal/schema/chat/api/read";
import type { Conversation, Member } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type {
  AppAuthor,
  MessageAuthor,
} from "@avazal/schema/chat/messages/message";

export type Members = ReadonlyMap<string, Member>;

export const membersById = (
  ...lists: readonly (readonly Member[])[]
): Members =>
  new Map(lists.flat().map((member) => [member.externalId, member] as const));

export const memberName = (members: Members, memberId: ExternalId | string) =>
  members.get(memberId)?.name ?? "Someone";

export const firstWord = (name: string) => name.split(" ")[0] ?? name;

export const firstName = (members: Members, memberId: ExternalId | string) =>
  firstWord(memberName(members, memberId));

export interface Speaker {
  readonly emoji: string | null;
  readonly id: string;
  readonly imageUrl: string | null;
  readonly isApp: boolean;
  readonly name: string;
}

export const speakerOf = (author: MessageAuthor, members: Members): Speaker => {
  switch (author._tag) {
    case "Member": {
      const member = members.get(author.memberId);
      return {
        id: author.memberId,
        name: memberName(members, author.memberId),
        imageUrl: member?.avatarUrl ?? null,
        emoji: null,
        isApp: member !== undefined && member.kind !== "person",
      };
    }
    case "App":
      return {
        id: author.appId,
        name: author.name,
        imageUrl: author.iconUrl,
        emoji: author.iconEmoji,
        isApp: true,
      };
    default:
      return {
        id: "unknown",
        name: "Someone",
        imageUrl: null,
        emoji: null,
        isApp: false,
      };
  }
};

export const memberSpeaker = (members: Members, memberId: ExternalId) =>
  speakerOf({ _tag: "Member", memberId }, members);

export const replierSpeaker = (
  members: Members,
  thread: { readonly replyApps: readonly AppAuthor[] },
  memberId: ExternalId
) => {
  const app = thread.replyApps.find((known) => known.memberId === memberId);
  return app === undefined
    ? memberSpeaker(members, memberId)
    : speakerOf({ _tag: "App", ...app }, members);
};

export const conversationTitle = (
  conversation: Conversation,
  members: Members
) => {
  if (conversation.dmMemberId !== null) {
    return memberName(members, conversation.dmMemberId);
  }
  return conversation.name ?? "Conversation";
};

export const isDirect = (conversation: Conversation) =>
  conversation.kind === "dm" ||
  conversation.kind === "group" ||
  conversation.kind === "self";

export const unreadTotal = (rows: readonly SidebarRow[]) =>
  rows.reduce((total, row) => total + (row.muted ? 0 : row.mentions), 0);

export const conversationSpeaker = (
  conversation: Conversation,
  members: Members,
  me: ExternalId | null
): Speaker | null => {
  const personId =
    conversation.dmMemberId ?? (conversation.kind === "self" ? me : null);
  if (personId !== null) {
    return memberSpeaker(members, personId);
  }
  return conversation.kind === "group"
    ? {
        id: conversation.externalId,
        name: conversation.name ?? "Group",
        imageUrl: null,
        emoji: null,
        isApp: false,
      }
    : null;
};

export const conversationWithId = (
  conversations: ReadonlyMap<string, Conversation>,
  id: Conversation["id"]
) => [...conversations.values()].find((candidate) => candidate.id === id);

export const isChannel = (conversation: Conversation | undefined) =>
  conversation?.kind === "channel" || conversation?.kind === "private";

export const conversationPlace = (
  conversation: Conversation | undefined,
  members: Members
) => {
  if (conversation === undefined) {
    return "Chat";
  }
  const title = conversationTitle(conversation, members);
  return isChannel(conversation) ? `#${title}` : title;
};
