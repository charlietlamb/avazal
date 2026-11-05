import type { ExternalId } from "@avazal/schema/chat-ids";
import { useQuery } from "@tanstack/react-query";
import { appProfile } from "@/chat/app-profile";
import { useDirectoryBackend } from "@/chat/directory-backend";
import { profileQuery } from "@/chat/directory-queries";
import { useCachedApp } from "@/chat/use-cached-app";
import { useChatDirectory } from "@/components/chat/chat-context";
import { placeholderProfile } from "@/components/chat/directory/directory-placeholders";

export const useProfileSubject = (profileId: ExternalId) => {
  const backend = useDirectoryBackend();
  const { members, workspaceId } = useChatDirectory();
  const known = members.get(profileId);
  const app = useCachedApp(workspaceId, known === undefined ? profileId : null);
  const query = useQuery(
    profileQuery(backend, workspaceId, app === null ? profileId : null)
  );
  if (app !== null && workspaceId !== null) {
    return {
      profile: appProfile(app, workspaceId),
      loading: false,
      failure: null,
    };
  }
  const placeholder = placeholderProfile(profileId);
  return {
    profile: query.data ?? {
      ...placeholder,
      member: known ?? placeholder.member,
    },
    loading: query.isPending,
    failure: query.isError
      ? {
          error: query.error,
          retry: () => query.refetch().catch(() => undefined),
        }
      : null,
  };
};
