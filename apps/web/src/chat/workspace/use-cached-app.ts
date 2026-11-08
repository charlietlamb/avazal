import type { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useSyncExternalStore } from "react";
import { cachedApp } from "@/chat/workspace/app-profile";

export const useCachedApp = (
  workspaceId: ChatWorkspaceId | null,
  appId: ExternalId | null
) => {
  const queryClient = useQueryClient();
  const subscribe = useCallback(
    (onChange: () => void) => queryClient.getQueryCache().subscribe(onChange),
    [queryClient]
  );
  const snapshot = () =>
    appId === null ? null : cachedApp(queryClient, workspaceId, appId);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
};
