import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import { queryOptions, skipToken } from "@tanstack/react-query";
import { chatKeys } from "@/chat/chat-keys";
import type { FilesInput } from "@/chat/surfaces-api";
import type { SurfacesBackend } from "@/chat/surfaces-backend";
import { INLINE_ERRORS } from "@/errors/error-policy";

const SURFACES_STALE_MS = 30_000;
const HUDDLES_POLL_MS = 60_000;
const TAB_TITLES_STALE_MS = 30 * 60_000;
const CONVERSATION_FILES: FilesInput = { kind: "all", sort: "recent" };

export const huddlesQuery = (
  backend: SurfacesBackend,
  workspaceId: ChatWorkspaceId | null
) =>
  queryOptions({
    queryKey: chatKeys.huddles(workspaceId),
    queryFn: workspaceId
      ? ({ signal }) => backend.fetchHuddles(workspaceId, signal)
      : skipToken,
    staleTime: SURFACES_STALE_MS,
    refetchInterval: HUDDLES_POLL_MS,
    meta: INLINE_ERRORS,
  });

export const conversationFilesQuery = (
  backend: SurfacesBackend,
  workspaceId: ChatWorkspaceId | null,
  conversationId: ConversationId
) =>
  queryOptions({
    queryKey: chatKeys.conversationFiles(workspaceId, conversationId),
    queryFn: ({ signal }) =>
      backend.fetchConversationFiles(
        conversationId,
        CONVERSATION_FILES,
        signal
      ),
    staleTime: SURFACES_STALE_MS,
    meta: INLINE_ERRORS,
  });

export const pinsQuery = (
  backend: SurfacesBackend,
  workspaceId: ChatWorkspaceId | null,
  conversationId: ConversationId,
  enabled: boolean
) =>
  queryOptions({
    queryKey: chatKeys.pins(workspaceId, conversationId),
    queryFn: enabled
      ? ({ signal }) => backend.fetchPins(conversationId, signal)
      : skipToken,
    staleTime: SURFACES_STALE_MS,
    meta: INLINE_ERRORS,
  });

export const bookmarksQuery = (
  backend: SurfacesBackend,
  workspaceId: ChatWorkspaceId | null,
  conversationId: ConversationId,
  enabled: boolean
) =>
  queryOptions({
    queryKey: chatKeys.bookmarks(workspaceId, conversationId),
    queryFn: enabled
      ? ({ signal }) => backend.fetchBookmarks(conversationId, signal)
      : skipToken,
    staleTime: SURFACES_STALE_MS,
    meta: INLINE_ERRORS,
  });

export const canvasQuery = (
  backend: SurfacesBackend,
  workspaceId: ChatWorkspaceId | null,
  conversationId: ConversationId,
  fileId: ExternalId
) =>
  queryOptions({
    queryKey: chatKeys.canvas(workspaceId, conversationId, fileId),
    queryFn: ({ signal }) =>
      backend.fetchCanvas(conversationId, fileId, signal),
    staleTime: SURFACES_STALE_MS,
    retry: false,
    meta: INLINE_ERRORS,
  });

export const tabTitlesQuery = (
  backend: SurfacesBackend,
  workspaceId: ChatWorkspaceId | null,
  conversationId: ConversationId,
  fileIds: readonly ExternalId[]
) =>
  queryOptions({
    queryKey: chatKeys.tabTitles(workspaceId, conversationId, fileIds),
    queryFn:
      fileIds.length === 0
        ? skipToken
        : ({ signal }) =>
            backend.fetchTabTitles(conversationId, fileIds, signal),
    placeholderData: (previous) => previous,
    staleTime: TAB_TITLES_STALE_MS,
    retry: false,
    meta: INLINE_ERRORS,
  });
