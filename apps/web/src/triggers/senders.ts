import type { RunSource } from "@avazal/schema/agents/runs/run";
import type { Member } from "@avazal/schema/chat/chat";

export interface Sender {
  readonly id: string;
  readonly image: string | null;
  readonly name: string;
}

export const senderOf = (
  memberId: string | null,
  people: readonly Member[]
): Sender | null => {
  const person = people.find(({ externalId }) => externalId === memberId);
  return person === undefined
    ? null
    : {
        id: person.externalId,
        image: person.avatarUrl,
        name: person.displayName || person.name,
      };
};

export const authorOf = (
  source: RunSource,
  people: readonly Member[]
): Sender | null => {
  if (source._tag !== "ChatThread" || source.author === undefined) {
    return null;
  }
  const { author } = source;
  if (author._tag === "App") {
    return { id: author.appId, image: author.iconUrl, name: author.name };
  }
  return author._tag === "Member" ? senderOf(author.memberId, people) : null;
};
