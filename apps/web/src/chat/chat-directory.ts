import type { Conversation, Member } from "@avazal/schema/chat";
import type { SidebarRow } from "@avazal/schema/chat-api";
import type { ExternalId } from "@avazal/schema/chat-ids";
import type { MessageAuthor } from "@avazal/schema/chat-message";

export type Members = ReadonlyMap<string, Member>;

export const membersById = (
  ...lists: readonly (readonly Member[])[]
): Members =>
  new Map(lists.flat().map((member) => [member.externalId, member] as const));

export const memberName = (members: Members, memberId: ExternalId | string) =>
  members.get(memberId)?.name ?? "Unknown";

export const firstName = (members: Members, memberId: ExternalId | string) =>
  memberName(members, memberId).split(" ")[0] ?? "";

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
        name: "Unknown",
        imageUrl: null,
        emoji: null,
        isApp: false,
      };
  }
};

export const memberSpeaker = (members: Members, memberId: ExternalId) =>
  speakerOf({ _tag: "Member", memberId }, members);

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

export interface SidebarSections {
  readonly channels: readonly SidebarRow[];
  readonly direct: readonly SidebarRow[];
}

export interface SidebarOptions {
  readonly hideMuted: boolean;
  readonly sort: "alphabetical" | "recent";
  readonly title: (conversation: Conversation) => string;
}

const DEFAULT_SIDEBAR: SidebarOptions = {
  hideMuted: false,
  sort: "alphabetical",
  title: (conversation) => conversation.name ?? "",
};

const latestOf = (row: SidebarRow) =>
  row.conversation.latestMessageAt?.getTime() ?? 0;

const sorter =
  ({ sort, title }: SidebarOptions) =>
  (left: SidebarRow, right: SidebarRow) =>
    sort === "recent"
      ? latestOf(right) - latestOf(left)
      : title(left.conversation).localeCompare(title(right.conversation));

const shownChannel = (
  row: SidebarRow,
  activeId: string | null,
  hideMuted: boolean
) =>
  !isDirect(row.conversation) &&
  (row.conversation.id === activeId ||
    !(row.conversation.archived || (hideMuted && row.muted)));

export const sidebarSections = (
  rows: readonly SidebarRow[],
  activeId: string | null = null,
  options: SidebarOptions = DEFAULT_SIDEBAR
): SidebarSections => {
  const order = sorter(options);
  return {
    channels: rows
      .filter((row) => shownChannel(row, activeId, options.hideMuted))
      .toSorted(order),
    direct: rows
      .filter((row) => isDirect(row.conversation) && !row.closed)
      .toSorted(order),
  };
};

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
