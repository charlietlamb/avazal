import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import type { LaterState } from "@avazal/schema/chat/messages/saved";
import {
  keepPreviousData,
  queryOptions,
  skipToken,
} from "@tanstack/react-query";
import { chatKeys } from "@/chat/data/chat-keys";
import type { SavedBackend } from "@/chat/saved/saved-backend";
import { polled } from "@/data/policy";

const SAVED_STALE_MS = 30_000;

export const draftsQuery = (
  workspaceId: ChatWorkspaceId | null,
  backend: SavedBackend
) =>
  queryOptions({
    queryKey: chatKeys.drafts(workspaceId),
    queryFn: workspaceId ? () => backend.fetchDrafts(workspaceId) : skipToken,
    ...polled(SAVED_STALE_MS),
  });

export const laterQuery = (
  workspaceId: ChatWorkspaceId | null,
  state: LaterState,
  backend: SavedBackend
) =>
  queryOptions({
    queryKey: chatKeys.later(workspaceId, state),
    queryFn: workspaceId
      ? () => backend.fetchLater(workspaceId, state)
      : skipToken,
    ...polled(SAVED_STALE_MS),
    placeholderData: keepPreviousData,
  });

export const sentQuery = (
  workspaceId: ChatWorkspaceId | null,
  backend: SavedBackend
) =>
  queryOptions({
    queryKey: chatKeys.sent(workspaceId),
    queryFn: workspaceId ? () => backend.fetchSent(workspaceId) : skipToken,
    ...polled(SAVED_STALE_MS),
  });

export const preferencesQuery = (backend: SavedBackend) =>
  queryOptions({
    queryKey: chatKeys.preferences,
    queryFn: backend.fetchPreferences,
    ...polled(5 * SAVED_STALE_MS),
  });
