import { ExternalId } from "@avazal/schema/chat/ids";
import type {
  Bookmark,
  BookmarkPatch,
  BookmarkRequest,
} from "@avazal/schema/chat/surfaces";
import type { SlackBookmark } from "../../schemas/surfaces";
import { nonEmpty, toId } from "../ids";

export const toBookmark = (bookmark: SlackBookmark): Bookmark => {
  const url = nonEmpty(bookmark.link ?? undefined);
  return {
    id: ExternalId.make(bookmark.id),
    kind: bookmark.type === "folder" ? "folder" : "link",
    title: nonEmpty(bookmark.title) ?? url ?? "Untitled",
    url,
    emoji: nonEmpty(bookmark.emoji ?? undefined),
    iconUrl: nonEmpty(bookmark.icon_url ?? undefined),
    parentId: toId(bookmark.parent_id ?? undefined),
  };
};

export const addBookmarkParams = (
  conversationId: ExternalId,
  request: BookmarkRequest
) => ({
  channel_id: conversationId,
  type: "link",
  title: request.title,
  link: request.url,
  emoji: request.emoji,
});

export const editBookmarkParams = (
  conversationId: ExternalId,
  bookmarkId: ExternalId,
  patch: BookmarkPatch
) => ({
  channel_id: conversationId,
  bookmark_id: bookmarkId,
  title: patch.title,
  link: patch.url,
  emoji: patch.emoji,
});
