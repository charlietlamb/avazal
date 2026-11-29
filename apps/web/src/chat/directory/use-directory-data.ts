import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { isInvitable } from "@/chat/channels/channel-admin";
import { useDirectoryBackend } from "@/chat/directory/directory-backend";
import {
  channelDirectoryQuery,
  channelsMatching,
  peopleDirectoryQuery,
  peopleMatching,
  usergroupsQuery,
} from "@/chat/directory/directory-queries";
import { isExternal } from "@/chat/directory/people-filters";
import type { DirectoryTab } from "@/chat/view/chat-view";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export const usePeople = (query: string, workspace?: ChatWorkspaceId) => {
  const backend = useDirectoryBackend();
  const { workspaceId } = useChatDirectory();
  return useQuery({
    ...peopleDirectoryQuery(backend, workspace ?? workspaceId),
    select: useMemo(() => peopleMatching(query), [query]),
  });
};

export const useChannelDirectory = (
  query: string,
  workspace?: ChatWorkspaceId
) => {
  const backend = useDirectoryBackend();
  const { workspaceId } = useChatDirectory();
  return useQuery({
    ...channelDirectoryQuery(backend, workspace ?? workspaceId),
    select: useMemo(() => channelsMatching(query), [query]),
  });
};

export const useUsergroups = (workspace?: ChatWorkspaceId) => {
  const backend = useDirectoryBackend();
  const { workspaceId } = useChatDirectory();
  return useQuery(usergroupsQuery(backend, workspace ?? workspaceId));
};

export const useDirectoryCounts = (): Readonly<
  Record<DirectoryTab, number | null>
> => {
  const { orgs } = useChatDirectory();
  const people = usePeople("").data?.filter(isInvitable) ?? null;
  const channels = useChannelDirectory("").data?.channels ?? null;
  const groups = useUsergroups().data?.usergroups ?? null;
  return {
    people: people?.length ?? null,
    channels:
      channels?.filter((channel) => !channel.conversation.archived).length ??
      null,
    groups: groups?.filter((group) => !group.disabled).length ?? null,
    external:
      people?.filter((member) => isExternal(member, orgs)).length ?? null,
  };
};
