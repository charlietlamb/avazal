import type { ExternalId } from "@avazal/schema/chat-ids";
import type { Reaction } from "@avazal/schema/chat-message";

const joinNames = (names: readonly string[]) => {
  if (names.length <= 1) {
    return names.join("");
  }
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
};

export const whoReacted = (
  reaction: Reaction,
  me: ExternalId | null,
  nameOf: (memberId: ExternalId) => string
): string => {
  const mine = me !== null && reaction.memberIds.includes(me);
  const others = reaction.memberIds.filter((id) => id !== me).map(nameOf);
  const hidden = reaction.count - reaction.memberIds.length;
  const names = [
    ...others,
    ...(hidden > 0 ? [hidden === 1 ? "1 other" : `${hidden} others`] : []),
    ...(mine ? ["you"] : []),
  ];
  const subject = names.length === 1 && mine ? "You" : joinNames(names);
  return `${subject} reacted with :${reaction.emoji}:`;
};
