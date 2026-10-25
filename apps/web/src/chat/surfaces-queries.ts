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
import type { FilesInput } from "@/chat/surfaces-api";
import type { SurfacesBackend } from "@/chat/surfaces-backend";
import { INLINE_ERRORS } from "@/errors/error-policy";

const SURFACES_STALE_MS = 30_000;
const HUDDLES_POLL_MS = 60_000;
const CONVERSATION_FILES: FilesInput = { kind: "all", sort: "recent" };

export const filesQuery = (
  backend: SurfacesBackend,
  workspaceId: ChatWorkspaceId | null,
  input: FilesInput
) =>
  queryOptions({
    queryKey: [...workspaceKey(workspaceId), "files", input.kind, input.sort],
    queryFn: workspaceId
      ? () => backend.fetchFiles(workspaceId, input)
      : skipToken,
    staleTime: SURFACES_STALE_MS,
    placeholderData: keepPreviousData,
    meta: INLINE_ERRORS,
  });

export const huddlesQuery = (
  backend: SurfacesBackend,
  workspaceId: ChatWorkspaceId | null
) =>
  queryOptions({
    queryKey: [...workspaceKey(workspaceId), "huddles"],
    queryFn: workspaceId ? () => backend.fetchHuddles(workspaceId) : skipToken,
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
    queryKey: [
      ...workspaceKey(workspaceId),
      "conversation-files",
      conversationId,
    ],
    queryFn: () =>
      backend.fetchConversationFiles(conversationId, CONVERSATION_FILES),
    staleTime: SURFACES_STALE_MS,
    meta: INLINE_ERRORS,
  });

export const pinsKey = (
  workspaceId: ChatWorkspaceId | null,
  conversationId: ConversationId
) => [...workspaceKey(workspaceId), "pins", conversationId] as const;

export const pinsQuery = (
  backend: SurfacesBackend,
  workspaceId: ChatWorkspaceId | null,
  conversationId: ConversationId,
  enabled: boolean
) =>
  queryOptions({
    queryKey: pinsKey(workspaceId, conversationId),
    queryFn: enabled ? () => backend.fetchPins(conversationId) : skipToken,
    staleTime: SURFACES_STALE_MS,
    meta: INLINE_ERRORS,
  });

export const bookmarksKey = (
  workspaceId: ChatWorkspaceId | null,
  conversationId: ConversationId
) => [...workspaceKey(workspaceId), "bookmarks", conversationId] as const;

export const bookmarksQuery = (
  backend: SurfacesBackend,
  workspaceId: ChatWorkspaceId | null,
  conversationId: ConversationId,
  enabled: boolean
) =>
  queryOptions({
    queryKey: bookmarksKey(workspaceId, conversationId),
    queryFn: enabled ? () => backend.fetchBookmarks(conversationId) : skipToken,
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
    queryKey: [...workspaceKey(workspaceId), "canvas", conversationId, fileId],
    queryFn: () => backend.fetchCanvas(conversationId, fileId),
    staleTime: SURFACES_STALE_MS,
    retry: false,
    meta: INLINE_ERRORS,
  });

export const listKey = (
  workspaceId: ChatWorkspaceId | null,
  conversationId: ConversationId,
  fileId: ExternalId
) => [...workspaceKey(workspaceId), "list", conversationId, fileId] as const;

export const listQuery = (
  backend: SurfacesBackend,
  workspaceId: ChatWorkspaceId | null,
  conversationId: ConversationId,
  fileId: ExternalId
) =>
  queryOptions({
    queryKey: listKey(workspaceId, conversationId, fileId),
    queryFn: () => backend.fetchList(conversationId, fileId),
    staleTime: SURFACES_STALE_MS,
    retry: false,
    meta: INLINE_ERRORS,
  });
