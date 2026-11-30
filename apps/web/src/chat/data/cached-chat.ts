import type { MessagePage, SidebarPage } from "@avazal/schema/chat/api/read";
import type { MessageHit } from "@avazal/schema/chat/api/search";
import type { Conversation, Member } from "@avazal/schema/chat/chat";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { DIRECTORY_LIMIT } from "@/chat/api/directory-api";
import { chatKeys } from "@/chat/data/chat-keys";

export interface CachedChat {
  readonly members?: readonly Member[];
  readonly messages?: readonly (ChatMessage | MessageHit)[];
  readonly replies?: readonly ChatMessage[];
  readonly root?: ChatMessage;
}

const messageOf = (entry: ChatMessage | MessageHit) =>
  "message" in entry ? entry.message : entry;

export const cachedMessages = (data: CachedChat | undefined) => [
  ...(data?.messages ?? []).map(messageOf),
  ...(data?.root === undefined ? [] : [data.root]),
  ...(data?.replies ?? []),
];

const cachedIn = (queryClient: QueryClient, workspaceId: ChatWorkspaceId) =>
  queryClient.getQueriesData<CachedChat>({
    queryKey: chatKeys.workspace(workspaceId),
  });

const memberIndex = (data: CachedChat | undefined, memberId: ExternalId) =>
  Array.isArray(data?.members)
    ? data.members.findIndex((member) => member.externalId === memberId)
    : -1;

const peopleIn = (queryClient: QueryClient, workspaceId: ChatWorkspaceId) =>
  queryClient.getQueryData<readonly Member[]>(
    chatKeys.directory(workspaceId, "people")
  );

const personIndex = (
  people: readonly Member[] | undefined,
  memberId: ExternalId
) => people?.findIndex((member) => member.externalId === memberId) ?? -1;

export const isMemberCached = (
  queryClient: QueryClient,
  workspaceId: ChatWorkspaceId,
  memberId: ExternalId
) =>
  personIndex(peopleIn(queryClient, workspaceId), memberId) !== -1 ||
  cachedIn(queryClient, workspaceId).some(
    ([, data]) => memberIndex(data, memberId) !== -1
  );

export const isMemberUnlisted = (
  queryClient: QueryClient,
  workspaceId: ChatWorkspaceId,
  memberId: ExternalId
) => {
  const people = peopleIn(queryClient, workspaceId);
  return (
    people !== undefined &&
    people.length < DIRECTORY_LIMIT &&
    personIndex(people, memberId) === -1
  );
};

export const patchCachedMember = (
  queryClient: QueryClient,
  workspaceId: ChatWorkspaceId,
  member: Member
) => {
  const people = peopleIn(queryClient, workspaceId);
  const person = personIndex(people, member.externalId);
  if (people !== undefined && person !== -1) {
    queryClient.setQueryData(
      chatKeys.directory(workspaceId, "people"),
      people.with(person, member)
    );
  }
  for (const [queryKey, data] of cachedIn(queryClient, workspaceId)) {
    const index = memberIndex(data, member.externalId);
    if (data?.members !== undefined && index !== -1) {
      queryClient.setQueryData<CachedChat>(queryKey, {
        ...data,
        members: data.members.with(index, member),
      });
    }
  }
};

export const cachedConversation = (
  queryClient: QueryClient,
  workspaceId: ChatWorkspaceId | null,
  conversationId: ConversationId
): Conversation | undefined =>
  queryClient.getQueryData<MessagePage>(
    chatKeys.messages(workspaceId, conversationId)
  )?.conversation ??
  queryClient
    .getQueryData<SidebarPage>(chatKeys.sidebar(workspaceId))
    ?.rows.find((row) => row.conversation.id === conversationId)?.conversation;

export const keysShowingFile = (
  queryClient: QueryClient,
  workspaceId: ChatWorkspaceId,
  fileId: ExternalId
): readonly QueryKey[] =>
  cachedIn(queryClient, workspaceId)
    .filter(([, data]) =>
      cachedMessages(data).some((message) =>
        message.files.some((file) => file.id === fileId)
      )
    )
    .map(([queryKey]) => queryKey);
