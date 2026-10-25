import type { ExternalId } from "@avazal/schema/chat-ids";
import type {
  Bookmark,
  BookmarkList,
  BookmarkPatch,
  BookmarkRequest,
} from "@avazal/schema/chat-surfaces";

export const draftBookmark = (
  id: ExternalId,
  request: BookmarkRequest
): Bookmark => ({
  id,
  kind: "link",
  title: request.title,
  url: request.url,
  emoji: request.emoji ?? null,
  iconUrl: null,
  parentId: null,
});

export const withBookmark = (
  list: BookmarkList,
  bookmark: Bookmark
): BookmarkList => ({ bookmarks: [...list.bookmarks, bookmark] });

export const replaceBookmark = (
  list: BookmarkList,
  id: ExternalId,
  bookmark: Bookmark
): BookmarkList => ({
  bookmarks: list.bookmarks.map((entry) =>
    entry.id === id ? bookmark : entry
  ),
});

export const patchBookmark = (
  list: BookmarkList,
  id: ExternalId,
  patch: BookmarkPatch
): BookmarkList => ({
  bookmarks: list.bookmarks.map((entry) =>
    entry.id === id
      ? {
          ...entry,
          title: patch.title ?? entry.title,
          url: patch.url ?? entry.url,
          emoji: patch.emoji ?? entry.emoji,
        }
      : entry
  ),
});

export const withoutBookmark = (
  list: BookmarkList,
  id: ExternalId
): BookmarkList => ({
  bookmarks: list.bookmarks.filter(
    (entry) => entry.id !== id && entry.parentId !== id
  ),
});

export interface BookmarkNode {
  readonly bookmark: Bookmark;
  readonly children: readonly Bookmark[];
}

export const bookmarkTree = (list: BookmarkList): readonly BookmarkNode[] => {
  const ids = new Set(list.bookmarks.map((entry) => entry.id));
  return list.bookmarks
    .filter((entry) => entry.parentId === null || !ids.has(entry.parentId))
    .map((bookmark) => ({
      bookmark,
      children:
        bookmark.kind === "folder"
          ? list.bookmarks.filter((entry) => entry.parentId === bookmark.id)
          : [],
    }));
};

const SCHEME = /^https?:\/\//i;
const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

export const bookmarkRequest = (
  title: string,
  url: string
): BookmarkRequest | null => {
  const raw = url.trim();
  if (raw === "" || (HAS_SCHEME.test(raw) && !SCHEME.test(raw))) {
    return null;
  }
  const href = SCHEME.test(raw) ? raw : `https://${raw}`;
  if (!URL.canParse(href)) {
    return null;
  }
  const name = title.trim();
  return { title: name === "" ? new URL(href).hostname : name, url: href };
};
