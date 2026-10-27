import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import type { LaterState } from "@avazal/schema/chat-saved";
import {
  keepPreviousData,
  queryOptions,
  skipToken,
} from "@tanstack/react-query";
import { workspaceKey } from "@/chat/chat-queries";
import type { SavedBackend } from "@/chat/saved-backend";

const SAVED_STALE_MS = 30_000;

export const preferencesKey = ["chat", "preferences"] as const;

export const draftsQuery = (
  workspaceId: ChatWorkspaceId | null,
  backend: SavedBackend
) =>
  queryOptions({
    queryKey: [...workspaceKey(workspaceId), "drafts"],
    queryFn: workspaceId ? () => backend.fetchDrafts(workspaceId) : skipToken,
    staleTime: SAVED_STALE_MS,
  });

export const laterKey = (workspaceId: ChatWorkspaceId | null) =>
  [...workspaceKey(workspaceId), "later"] as const;

export const laterQuery = (
  workspaceId: ChatWorkspaceId | null,
  state: LaterState,
  backend: SavedBackend
) =>
  queryOptions({
    queryKey: [...laterKey(workspaceId), state],
    queryFn: workspaceId
      ? () => backend.fetchLater(workspaceId, state)
      : skipToken,
    staleTime: SAVED_STALE_MS,
    placeholderData: keepPreviousData,
  });

export const sentQuery = (
  workspaceId: ChatWorkspaceId | null,
  backend: SavedBackend
) =>
  queryOptions({
    queryKey: [...workspaceKey(workspaceId), "sent"],
    queryFn: workspaceId ? () => backend.fetchSent(workspaceId) : skipToken,
    staleTime: SAVED_STALE_MS,
  });

export const preferencesQuery = (backend: SavedBackend) =>
  queryOptions({
    queryKey: preferencesKey,
    queryFn: backend.fetchPreferences,
    staleTime: 5 * SAVED_STALE_MS,
  });

export const activityDoneQuery = (
  workspaceId: ChatWorkspaceId | null,
  backend: SavedBackend
) =>
  queryOptions({
    queryKey: [...workspaceKey(workspaceId), "activity-done"],
    queryFn: workspaceId
      ? () => backend.fetchActivityDone(workspaceId)
      : skipToken,
    staleTime: SAVED_STALE_MS,
  });
