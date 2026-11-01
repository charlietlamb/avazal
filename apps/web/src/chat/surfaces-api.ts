import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import {
  Bookmark,
  BookmarkList,
  type BookmarkPatch,
  type BookmarkRequest,
  CanvasDocument,
  type FileFilter,
  type FileSort,
  FilesPage,
  HuddlesPage,
  MessageList,
  TabTitles,
} from "@avazal/schema/chat-surfaces";
import { Schema } from "effect";
import { fileUrl } from "@/chat/file-urls";
import { jsonBody, request } from "@/mail/mail-api";

const decodeFiles = Schema.decodeUnknownSync(FilesPage);
const decodeHuddles = Schema.decodeUnknownSync(HuddlesPage);
const decodeMessages = Schema.decodeUnknownSync(MessageList);
const decodeBookmarks = Schema.decodeUnknownSync(BookmarkList);
const decodeBookmark = Schema.decodeUnknownSync(Bookmark);
const decodeCanvas = Schema.decodeUnknownSync(CanvasDocument);
const decodeTabTitles = Schema.decodeUnknownSync(TabTitles);

export interface FilesInput {
  readonly kind: FileFilter;
  readonly sort: FileSort;
}

export type FileVariant = "thumb" | "full";

const json = async (path: string, init?: RequestInit) =>
  (await request(path, init)).json();

const conversationPath = (conversationId: ConversationId) =>
  `/v1/chat/conversations/${conversationId}`;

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
  decodeFiles(
    await json(
      `/v1/chat/workspaces/${workspaceId}/files?${filesParams(input)}`,
      { signal }
    )
  );

export const fetchHuddles = async (
  workspaceId: ChatWorkspaceId,
  signal?: AbortSignal
) =>
  decodeHuddles(
    await json(`/v1/chat/workspaces/${workspaceId}/huddles`, { signal })
  );

export const fetchConversationFiles = async (
  conversationId: ConversationId,
  input: FilesInput,
  signal?: AbortSignal
) =>
  decodeFiles(
    await json(
      `${conversationPath(conversationId)}/files?${filesParams(input)}`,
      { signal }
    )
  );

export const fetchPins = async (
  conversationId: ConversationId,
  signal?: AbortSignal
) =>
  decodeMessages(
    await json(`${conversationPath(conversationId)}/pins`, { signal })
  );

export const fetchBookmarks = async (
  conversationId: ConversationId,
  signal?: AbortSignal
) =>
  decodeBookmarks(
    await json(`${conversationPath(conversationId)}/bookmarks`, { signal })
  );

export const addBookmark = async (
  conversationId: ConversationId,
  body: BookmarkRequest
) =>
  decodeBookmark(
    await json(
      `${conversationPath(conversationId)}/bookmarks`,
      jsonBody("POST", body)
    )
  );

export const editBookmark = async (
  conversationId: ConversationId,
  bookmarkId: ExternalId,
  body: BookmarkPatch
) =>
  decodeBookmark(
    await json(
      bookmarkPath(conversationId, bookmarkId),
      jsonBody("PATCH", body)
    )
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
  decodeCanvas(
    await json(filePath(conversationId, "canvases", fileId), { signal })
  );

export const fetchTabTitles = async (
  conversationId: ConversationId,
  fileIds: readonly ExternalId[],
  signal?: AbortSignal
) =>
  decodeTabTitles(
    await json(
      `${conversationPath(conversationId)}/tab-titles?${new URLSearchParams({ fileIds: fileIds.join(",") })}`,
      { signal }
    )
  );

export const fileHref = (
  workspaceId: ChatWorkspaceId,
  fileId: ExternalId,
  variant: FileVariant
) => fileUrl(workspaceId, fileId, variant);
