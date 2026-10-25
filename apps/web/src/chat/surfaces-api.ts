import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import { ChatList, ListCellUpdate, ListItem } from "@avazal/schema/chat-lists";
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
const decodeList = Schema.decodeUnknownSync(ChatList);
const decodeItem = Schema.decodeUnknownSync(ListItem);
const encodeCellUpdate = Schema.encodeSync(ListCellUpdate);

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
  kind: "canvases" | "lists",
  fileId: ExternalId
) =>
  `${conversationPath(conversationId)}/${kind}/${encodeURIComponent(fileId)}`;

const filesParams = ({ kind, sort }: FilesInput) =>
  new URLSearchParams({ kind, sort });

export const fetchFiles = async (
  workspaceId: ChatWorkspaceId,
  input: FilesInput
) =>
  decodeFiles(
    await json(`/v1/chat/workspaces/${workspaceId}/files?${filesParams(input)}`)
  );

export const fetchHuddles = async (workspaceId: ChatWorkspaceId) =>
  decodeHuddles(await json(`/v1/chat/workspaces/${workspaceId}/huddles`));

export const fetchConversationFiles = async (
  conversationId: ConversationId,
  input: FilesInput
) =>
  decodeFiles(
    await json(
      `${conversationPath(conversationId)}/files?${filesParams(input)}`
    )
  );

export const fetchPins = async (conversationId: ConversationId) =>
  decodeMessages(await json(`${conversationPath(conversationId)}/pins`));

export const fetchBookmarks = async (conversationId: ConversationId) =>
  decodeBookmarks(await json(`${conversationPath(conversationId)}/bookmarks`));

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
  fileId: ExternalId
) => decodeCanvas(await json(filePath(conversationId, "canvases", fileId)));

export const fetchList = async (
  conversationId: ConversationId,
  fileId: ExternalId
) => decodeList(await json(filePath(conversationId, "lists", fileId)));

export const updateListItem = async (
  conversationId: ConversationId,
  fileId: ExternalId,
  itemId: ExternalId,
  update: ListCellUpdate
) =>
  decodeItem(
    await json(
      `${filePath(conversationId, "lists", fileId)}/items/${encodeURIComponent(itemId)}`,
      jsonBody("PATCH", encodeCellUpdate(update))
    )
  );

export const fileHref = (
  workspaceId: ChatWorkspaceId,
  fileId: ExternalId,
  variant: FileVariant
) => fileUrl(workspaceId, fileId, variant);
