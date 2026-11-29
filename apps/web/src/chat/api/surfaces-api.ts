import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import {
  Bookmark,
  BookmarkList,
  type BookmarkPatch,
  type BookmarkRequest,
  CanvasDirectory,
  CanvasDocument,
  CreatedSurface,
  type FileFilter,
  type FileSort,
  FilesPage,
  HuddlesPage,
  type SurfaceCreate,
  TabTitles,
} from "@avazal/schema/chat/surfaces";
import {
  CanvasCommentStart,
  CanvasCommentStarted,
  CanvasComments,
} from "@avazal/schema/documents/canvas-comments";
import type { TaskCommentAttempt } from "@avazal/schema/tasks/comments";
import { Schema } from "effect";
import { conversationPath, workspacePath } from "@/chat/api/chat-http";
import { fileUrl } from "@/chat/media/file-urls";
import { jsonBody, request, requestJson } from "@/lib/network/api";

export interface FilesInput {
  readonly kind: FileFilter;
  readonly sort: FileSort;
}

export type FileVariant = "thumb" | "full";

const bookmarkPath = (conversationId: ConversationId, bookmarkId: ExternalId) =>
  `${conversationPath(conversationId)}/bookmarks/${encodeURIComponent(bookmarkId)}`;

const filePath = (
  conversationId: ConversationId,
  kind: "canvases",
  fileId: ExternalId
) =>
  `${conversationPath(conversationId)}/${kind}/${encodeURIComponent(fileId)}`;

const filesParams = ({ kind, sort }: FilesInput) =>
  new URLSearchParams({ kind, sort });

export const fetchFiles = async (
  workspaceId: ChatWorkspaceId,
  input: FilesInput,
  signal?: AbortSignal
) =>
  requestJson(
    FilesPage,
    `${workspacePath(workspaceId)}/files?${filesParams(input)}`,
    {
      signal,
    }
  );

export const fetchCanvases = async (
  workspaceId: ChatWorkspaceId,
  signal?: AbortSignal
) =>
  requestJson(CanvasDirectory, `${workspacePath(workspaceId)}/canvases`, {
    signal,
  });

export const fetchHuddles = async (
  workspaceId: ChatWorkspaceId,
  signal?: AbortSignal
) =>
  requestJson(HuddlesPage, `${workspacePath(workspaceId)}/huddles`, { signal });

export const fetchConversationFiles = async (
  conversationId: ConversationId,
  input: FilesInput,
  signal?: AbortSignal
) =>
  requestJson(
    FilesPage,
    `${conversationPath(conversationId)}/files?${filesParams(input)}`,
    { signal }
  );

export const fetchBookmarks = async (
  conversationId: ConversationId,
  signal?: AbortSignal
) =>
  requestJson(BookmarkList, `${conversationPath(conversationId)}/bookmarks`, {
    signal,
  });

export const addBookmark = async (
  conversationId: ConversationId,
  body: BookmarkRequest
) =>
  requestJson(
    Bookmark,
    `${conversationPath(conversationId)}/bookmarks`,
    jsonBody("POST", body)
  );

export const createSurface = async (
  conversationId: ConversationId,
  body: SurfaceCreate
) =>
  requestJson(
    CreatedSurface,
    `${conversationPath(conversationId)}/surfaces`,
    jsonBody("POST", body)
  );

export const editBookmark = async (
  conversationId: ConversationId,
  bookmarkId: ExternalId,
  body: BookmarkPatch
) =>
  requestJson(
    Bookmark,
    bookmarkPath(conversationId, bookmarkId),
    jsonBody("PATCH", body)
  );

export const removeBookmark = async (
  conversationId: ConversationId,
  bookmarkId: ExternalId
) => {
  await request(bookmarkPath(conversationId, bookmarkId), {
    method: "DELETE",
  });
};

export const fetchCanvas = async (
  conversationId: ConversationId,
  fileId: ExternalId,
  signal?: AbortSignal
) =>
  requestJson(CanvasDocument, filePath(conversationId, "canvases", fileId), {
    signal,
  });

export const fetchCanvasComments = async (
  conversationId: ConversationId,
  fileId: ExternalId,
  signal?: AbortSignal
) =>
  requestJson(
    CanvasComments,
    `${filePath(conversationId, "canvases", fileId)}/comments`,
    { signal }
  );

const encodeCommentStart = Schema.encodeSync(CanvasCommentStart);

export const startCanvasComment = (
  conversationId: ConversationId,
  fileId: ExternalId,
  block: string,
  content: RichText,
  attempt: TaskCommentAttempt
) =>
  requestJson(
    CanvasCommentStarted,
    `${filePath(conversationId, "canvases", fileId)}/comments`,
    jsonBody("POST", encodeCommentStart({ block, content, ...attempt }))
  );

export const fetchTabTitles = async (
  conversationId: ConversationId,
  fileIds: readonly ExternalId[],
  signal?: AbortSignal
) =>
  requestJson(
    TabTitles,
    `${conversationPath(conversationId)}/tab-titles?${new URLSearchParams({ fileIds: fileIds.join(",") })}`,
    { signal }
  );

export const fileHref = (
  workspaceId: ChatWorkspaceId,
  fileId: ExternalId,
  variant: FileVariant
) => fileUrl(workspaceId, fileId, variant);
