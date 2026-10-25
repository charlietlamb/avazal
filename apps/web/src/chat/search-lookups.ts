import type { Conversation } from "@avazal/schema/chat";
import type { SearchPage } from "@avazal/schema/chat-search-api";
import { type Members, membersById } from "@/chat/chat-directory";

export interface SearchLookups {
  readonly conversations: ReadonlyMap<string, Conversation>;
  readonly members: Members;
}

export const searchLookups = (
  page: SearchPage,
  known: {
    readonly conversations: ReadonlyMap<string, Conversation>;
    readonly members: Members;
  }
): SearchLookups => ({
  conversations: new Map(
    [
      ...known.conversations.values(),
      ...page.conversations,
      ...page.channels,
    ].map((conversation) => [conversation.id, conversation] as const)
  ),
  members: new Map([
    ...known.members,
    ...membersById(page.members, page.people),
  ]),
});
