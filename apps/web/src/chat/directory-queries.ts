import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import {
  keepPreviousData,
  queryOptions,
  skipToken,
} from "@tanstack/react-query";
import { workspaceKey } from "@/chat/chat-queries";
import type { SearchInput } from "@/chat/directory-api";
import type { DirectoryBackend } from "@/chat/directory-backend";

const DIRECTORY_STALE_MS = 60_000;

export const channelDirectoryQuery = (
  backend: DirectoryBackend,
  workspaceId: ChatWorkspaceId | null,
  query: string
) =>
  queryOptions({
    queryKey: [...workspaceKey(workspaceId), "directory", "channels", query],
    queryFn: workspaceId
      ? () => backend.fetchChannelDirectory(workspaceId, query)
      : skipToken,
    staleTime: DIRECTORY_STALE_MS,
    placeholderData: keepPreviousData,
  });

export const peopleDirectoryQuery = (
  backend: DirectoryBackend,
  workspaceId: ChatWorkspaceId | null,
  query: string
) =>
  queryOptions({
    queryKey: [...workspaceKey(workspaceId), "directory", "people", query],
    queryFn: workspaceId
      ? () => backend.fetchDirectoryMembers(workspaceId, query)
      : skipToken,
    staleTime: DIRECTORY_STALE_MS,
    placeholderData: keepPreviousData,
  });

export const usergroupsQuery = (
  backend: DirectoryBackend,
  workspaceId: ChatWorkspaceId | null
) =>
  queryOptions({
    queryKey: [...workspaceKey(workspaceId), "directory", "usergroups"],
    queryFn: workspaceId
      ? () => backend.fetchUsergroups(workspaceId)
      : skipToken,
    staleTime: DIRECTORY_STALE_MS,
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
    staleTime: DIRECTORY_STALE_MS,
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
    staleTime: DIRECTORY_STALE_MS,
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
    staleTime: DIRECTORY_STALE_MS,
    placeholderData: keepPreviousData,
  });
