import type { Member } from "@avazal/schema/chat";
import type { ChannelDirectory } from "@avazal/schema/chat-channels-api";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import { matchesWords } from "@avazal/schema/match";
import {
  keepPreviousData,
  queryOptions,
  skipToken,
} from "@tanstack/react-query";
import { matchesMember } from "@/chat/channel-admin";
import { workspaceKey } from "@/chat/chat-queries";
import type { SearchInput } from "@/chat/directory-api";
import type { DirectoryBackend } from "@/chat/directory-backend";
import { polled, STREAMED } from "@/data/policy";

const SEARCH_STALE_MS = 60_000;

export const channelDirectoryQuery = (
  backend: DirectoryBackend,
  workspaceId: ChatWorkspaceId | null
) =>
  queryOptions({
    queryKey: [...workspaceKey(workspaceId), "directory", "channels"],
    queryFn: workspaceId
      ? () => backend.fetchChannelDirectory(workspaceId, "")
      : skipToken,
    ...STREAMED,
  });

export const channelsMatching =
  (query: string) =>
  (directory: ChannelDirectory): ChannelDirectory => ({
    channels: directory.channels.filter(({ conversation }) =>
      matchesWords(
        query,
        conversation.name,
        conversation.topic,
        conversation.purpose
      )
    ),
  });

export const peopleDirectoryQuery = (
  backend: DirectoryBackend,
  workspaceId: ChatWorkspaceId | null
) =>
  queryOptions({
    queryKey: [...workspaceKey(workspaceId), "directory", "people"],
    queryFn: workspaceId
      ? () => backend.fetchDirectoryMembers(workspaceId, "")
      : skipToken,
    ...STREAMED,
  });

export const peopleMatching =
  (query: string) =>
  (people: readonly Member[]): readonly Member[] =>
    people.filter((member) => matchesMember(member, query));

export const usergroupsQuery = (
  backend: DirectoryBackend,
  workspaceId: ChatWorkspaceId | null
) =>
  queryOptions({
    queryKey: [...workspaceKey(workspaceId), "directory", "usergroups"],
    queryFn: workspaceId
      ? () => backend.fetchUsergroups(workspaceId)
      : skipToken,
    ...STREAMED,
  });

export const conversationMembersQuery = (
  backend: DirectoryBackend,
  workspaceId: ChatWorkspaceId | null,
  conversationId: ConversationId | null
) =>
  queryOptions({
    queryKey: [
      ...workspaceKey(workspaceId),
      "conversation-members",
      conversationId,
    ],
    queryFn: conversationId
      ? () => backend.fetchConversationMembers(conversationId)
      : skipToken,
    ...STREAMED,
  });

export const profileQuery = (
  backend: DirectoryBackend,
  workspaceId: ChatWorkspaceId | null,
  memberId: ExternalId | null
) =>
  queryOptions({
    queryKey: [...workspaceKey(workspaceId), "profile", memberId],
    queryFn:
      workspaceId && memberId
        ? () => backend.fetchProfile(workspaceId, memberId)
        : skipToken,
    ...STREAMED,
  });

export const chatSearchQuery = (
  backend: DirectoryBackend,
  input: SearchInput | null
) =>
  queryOptions({
    queryKey: [
      ...workspaceKey(input?.workspaceId ?? null),
      "search",
      input === null ? null : { ...input },
    ],
    queryFn:
      input && input.q.trim() !== ""
        ? () => backend.searchChat(input)
        : skipToken,
    ...polled(SEARCH_STALE_MS),
    placeholderData: keepPreviousData,
  });
