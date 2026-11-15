import type { Conversation, Member } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { useQuery } from "@tanstack/react-query";
import { useDirectoryBackend } from "@/chat/directory/directory-backend";
import { conversationMembersQuery } from "@/chat/directory/directory-queries";

const NO_MEMBERS: readonly Member[] = [];

export const isPerson = (member: Member) => member.kind === "person";

export const memberFaces = (
  authors: readonly ExternalId[],
  listed: readonly Member[]
): readonly ExternalId[] => {
  if (listed.length === 0) {
    return authors;
  }
  const ids = new Set(listed.map((member) => member.externalId));
  return [...new Set([...authors.filter((id) => ids.has(id)), ...ids])];
};

export function useConversationMembers(
  conversation: Conversation,
  authors: readonly ExternalId[] = []
) {
  const backend = useDirectoryBackend();
  const loaded = useQuery(
    conversationMembersQuery(backend, conversation.workspaceId, conversation.id)
  ).data?.members;
  const listed = loaded ?? NO_MEMBERS;
  const people = listed.filter(isPerson);
  return {
    faces: memberFaces(authors, people),
    listed,
    peopleCount: loaded === undefined ? null : people.length,
  };
}
