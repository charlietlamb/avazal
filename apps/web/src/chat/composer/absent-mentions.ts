import type { Conversation, Member } from "@avazal/schema/chat";
import type { ExternalId } from "@avazal/schema/chat-ids";
import { blockInlines, type RichText } from "@avazal/schema/chat-rich-text";

export const listNames = (names: readonly string[]) =>
  names.length < 2
    ? (names[0] ?? "")
    : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

const isAgent = (member: Member) =>
  (member.kind === "bot" || member.kind === "agent" || member.kind === "app") &&
  !member.deleted;

const takesMembers = (conversation: Conversation) =>
  conversation.kind === "channel" || conversation.kind === "private";

const mentionedIds = (content: RichText): readonly ExternalId[] => [
  ...new Set(
    content.blocks
      .flatMap(blockInlines)
      .flatMap((inline) =>
        inline._tag === "MemberMention" ? [inline.memberId] : []
      )
  ),
];

export const absentAgents = (
  content: RichText,
  conversation: Conversation,
  listed: readonly Member[],
  directory: ReadonlyMap<string, Member>
): readonly Member[] => {
  if (!takesMembers(conversation) || listed.length === 0) {
    return [];
  }
  const inside = new Set(listed.map((member) => member.externalId));
  return mentionedIds(content).flatMap((id) => {
    const member = directory.get(id);
    return member !== undefined && isAgent(member) && !inside.has(id)
      ? [member]
      : [];
  });
};

export const absentNotice = (absent: readonly Member[], channel: string) => {
  const names = listNames(absent.map((member) => member.name));
  const one = absent.length === 1;
  return {
    title: `${names} ${one ? "isn't" : "aren't"} in #${channel}`,
    detail: `${one ? "It" : "They"} won't see your mention until you add ${one ? "it" : "them"}.`,
    added: `Added ${names} to #${channel}`,
    again: `Mention ${one ? "it" : "them"} again to get a reply.`,
  };
};
