import type { ChannelDirectory } from "@avazal/schema/chat/api/channels";
import type { Member } from "@avazal/schema/chat/chat";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { matchesWords } from "@avazal/schema/match";
import {
  keepPreviousData,
  queryOptions,
  skipToken,
} from "@tanstack/react-query";
import type { SearchInput } from "@/chat/api/directory-api";
import { matchesMember } from "@/chat/channels/channel-admin";
import { chatKeys } from "@/chat/data/chat-keys";
import type { DirectoryBackend } from "@/chat/directory/directory-backend";
import { polled, STREAMED } from "@/data/policy";
import { INLINE_ERRORS } from "@/errors/error-policy";

const SEARCH_STALE_MS = 60_000;
const AFFINITY_STALE_MS = 300_000;
const USERGROUPS_STALE_MS = 300_000;

export const channelDirectoryQuery = (
  backend: DirectoryBackend,
  workspaceId: ChatWorkspaceId | null
) =>
  queryOptions({
    queryKey: chatKeys.directory(workspaceId, "channels"),
    queryFn: workspaceId
      ? () => backend.fetchChannelDirectory(workspaceId, "")
      : skipToken,
    ...STREAMED,
  });

const unfiltered = <Data>(data: Data) => data;

export const channelsMatching = (query: string) =>
  query.trim() === ""
    ? unfiltered<ChannelDirectory>
    : (directory: ChannelDirectory): ChannelDirectory => ({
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
    queryKey: chatKeys.directory(workspaceId, "people"),
    queryFn: workspaceId
      ? () => backend.fetchDirectoryMembers(workspaceId, "")
      : skipToken,
    ...STREAMED,
  });

export const peopleMatching = (query: string) =>
  query.trim() === ""
    ? unfiltered<readonly Member[]>
    : (people: readonly Member[]): readonly Member[] =>
        people.filter((member) => matchesMember(member, query));

export const usergroupsQuery = (
  backend: DirectoryBackend,
  workspaceId: ChatWorkspaceId | null
) =>
  queryOptions({
    queryKey: chatKeys.directory(workspaceId, "usergroups"),
    queryFn: workspaceId
      ? () => backend.fetchUsergroups(workspaceId)
      : skipToken,
    ...polled(USERGROUPS_STALE_MS),
  });

export const affinityQuery = (
  backend: DirectoryBackend,
  workspaceId: ChatWorkspaceId | null
) =>
  queryOptions({
    queryKey: chatKeys.directory(workspaceId, "affinity"),
    queryFn: workspaceId ? () => backend.fetchAffinity(workspaceId) : skipToken,
    staleTime: AFFINITY_STALE_MS,
  });

export const conversationMembersQuery = (
  backend: Pick<DirectoryBackend, "fetchConversationMembers">,
  workspaceId: ChatWorkspaceId | null,
  conversationId: ConversationId | null
) =>
  queryOptions({
    queryKey: chatKeys.conversationMembers(workspaceId, conversationId),
    queryFn: conversationId
      ? () => backend.fetchConversationMembers(conversationId)
      : skipToken,
    ...STREAMED,
    meta: INLINE_ERRORS,
  });

export const profileQuery = (
  backend: DirectoryBackend,
  workspaceId: ChatWorkspaceId | null,
  memberId: ExternalId | null
) =>
  queryOptions({
    queryKey: chatKeys.profile(workspaceId, memberId),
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
    queryKey: chatKeys.search(
      input?.workspaceId ?? null,
      input === null ? null : { ...input }
    ),
    queryFn: input ? () => backend.searchChat(input) : skipToken,
    ...polled(SEARCH_STALE_MS),
    placeholderData: keepPreviousData,
  });
