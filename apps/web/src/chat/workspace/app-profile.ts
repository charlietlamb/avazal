import type { MemberProfile } from "@avazal/schema/chat/api/read";
import type { Member } from "@avazal/schema/chat/chat";
import type { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import type {
  AppAuthor,
  ChatMessage,
  MessageAuthor,
} from "@avazal/schema/chat/messages/message";
import type { QueryClient } from "@tanstack/react-query";
import { chatKeys } from "@/chat/data/chat-keys";
import type { Members } from "@/chat/directory/chat-directory";

export const isAppMember = (member: Member) =>
  member.kind === "bot" || member.kind === "app";

export const isAddableApp = (member: Member) =>
  isAppMember(member) && !member.deleted;

export const authorProfileId = (
  author: MessageAuthor,
  members: Members
): ExternalId | null => {
  switch (author._tag) {
    case "Member":
      return author.memberId;
    case "App": {
      const bot =
        author.memberId === null ? undefined : members.get(author.memberId);
      return bot !== undefined && isAppMember(bot)
        ? bot.externalId
        : author.appId;
    }
    default:
      return null;
  }
};

export const appProfile = (
  app: AppAuthor,
  workspaceId: ChatWorkspaceId
): MemberProfile => ({
  member: {
    workspaceId,
    externalId: app.appId,
    orgExternalId: null,
    kind: "app",
    name: app.name,
    displayName: null,
    title: null,
    email: null,
    avatarUrl: app.iconUrl,
    avatarImages: [],
    timeZone: null,
    pronouns: null,
    fields: [],
    status: null,
    deleted: false,
    guest: false,
    admin: false,
  },
  presence: null,
});

interface CachedMessages {
  readonly messages?: readonly ChatMessage[];
  readonly replies?: readonly ChatMessage[];
  readonly root?: ChatMessage;
}

const messagesIn = (data: CachedMessages | undefined) => [
  ...(data?.messages ?? []),
  ...(data?.root === undefined ? [] : [data.root]),
  ...(data?.replies ?? []),
];

export const cachedApp = (
  queryClient: QueryClient,
  workspaceId: ChatWorkspaceId | null,
  appId: ExternalId
): AppAuthor | null => {
  const posts = [
    ...queryClient.getQueriesData<CachedMessages>({
      queryKey: chatKeys.messages(workspaceId),
    }),
    ...queryClient.getQueriesData<CachedMessages>({
      queryKey: chatKeys.replies(workspaceId),
    }),
  ]
    .flatMap(([, data]) => messagesIn(data))
    .filter(
      (message) =>
        message.author._tag === "App" && message.author.appId === appId
    );
  const latest = posts.reduce<ChatMessage | null>(
    (newest, message) =>
      newest === null || message.sentAt > newest.sentAt ? message : newest,
    null
  );
  return latest?.author._tag === "App" ? latest.author : null;
};
