import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { queryOptions, skipToken } from "@tanstack/react-query";
import { type FilesInput, fetchCanvases } from "@/chat/api/surfaces-api";
import { chatKeys } from "@/chat/data/chat-keys";
import type { SurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { polled } from "@/data/policy";
import { INLINE_ERRORS } from "@/errors/error-policy";

const SURFACES_STALE_MS = 30_000;
const HUDDLES_POLL_MS = 60_000;
const TAB_TITLES_STALE_MS = 30 * 60_000;
const CANVASES_STALE_MS = 60_000;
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
    ...polled(SURFACES_STALE_MS),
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
    ...polled(SURFACES_STALE_MS),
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
    ...polled(SURFACES_STALE_MS),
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
    ...polled(SURFACES_STALE_MS),
    retry: false,
    meta: INLINE_ERRORS,
  });

export const canvasDirectoryQuery = (workspaceId: ChatWorkspaceId) =>
  queryOptions({
    queryKey: chatKeys.canvases(workspaceId),
    queryFn: ({ signal }) => fetchCanvases(workspaceId, signal),
    ...polled(CANVASES_STALE_MS),
    retry: false,
    meta: INLINE_ERRORS,
  });

export const tabTitlesQuery = (
  backend: SurfacesBackend,
  workspaceId: ChatWorkspaceId | null,
  conversationId: ConversationId | null,
  fileIds: readonly ExternalId[]
) =>
  queryOptions({
    queryKey: chatKeys.tabTitles(workspaceId, conversationId, fileIds),
    queryFn:
      conversationId === null || fileIds.length === 0
        ? skipToken
        : ({ signal }) =>
            backend.fetchTabTitles(conversationId, fileIds, signal),
    placeholderData: (previous) => previous,
    ...polled(TAB_TITLES_STALE_MS),
    retry: false,
    meta: INLINE_ERRORS,
  });
