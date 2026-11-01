import { ExternalId } from "@avazal/schema/chat-ids";
import type { ChatList } from "@avazal/schema/chat-lists";
import type { Bookmark, BookmarkList } from "@avazal/schema/chat-surfaces";
import { DocumentId, DocumentRevisionId } from "@avazal/schema/documents";
import { draftBookmark } from "@/chat/bookmark-cache";
import type { SurfacesBackend } from "@/chat/surfaces-backend";
import { BROKEN_IMAGE_HREF } from "@/components/dev/broken-image";
import { FIXTURE_TAB_TITLES } from "@/components/dev/chat-surface-tabs";
import {
  FIXTURE_BOOKMARKS,
  FIXTURE_CANVAS,
  FIXTURE_FILES,
  FIXTURE_HUDDLES,
  FIXTURE_IMAGE_HREF,
  FIXTURE_LIST,
  fixturePins,
  SURFACE_MEMBERS,
} from "@/components/dev/chat-surfaces-fixture";
import {
  SNIPPET_FILE,
  SNIPPET_HREF,
} from "@/components/dev/chat-type-fixtures";
import { PILOT_MARKDOWN } from "@/documents/files-fixtures";
import { MailRequestError } from "@/mail/mail-api";

const REJECTED = 422;
const LATENCY_MS = 250;
const FAIL = /fail/i;

const rejected = (path: string, reason: string) =>
  new MailRequestError(path, REJECTED, { _tag: "ChatRejected", reason });

const later = <T>(value: () => T) =>
  new Promise<T>((resolve, reject) => {
    setTimeout(() => {
      try {
        resolve(value());
      } catch (error) {
        reject(error);
      }
    }, LATENCY_MS);
  });

const FIXTURE_CANVAS_DOCUMENT = {
  node: {
    id: DocumentId.make("doc_pilot_canvas"),
    parentId: null,
    name: FIXTURE_CANVAS.title,
    kind: "file" as const,
    revisionId: DocumentRevisionId.make("drev_pilot_canvas"),
    version: 1,
    updatedAt: "2026-10-28T22:00:00.000Z",
  },
  markdown: PILOT_MARKDOWN,
  draft: null,
  source: {
    provider: "slack",
    remoteId: FIXTURE_CANVAS.fileId,
    url: FIXTURE_CANVAS.link?.webUrl ?? null,
    canWrite: true,
  },
};

const byName = (left: string, right: string) => left.localeCompare(right);

export const fixtureSurfacesBackend = (
  options: { readonly brokenImages?: boolean; readonly listsOff: boolean } = {
    listsOff: false,
  }
): SurfacesBackend => {
  let bookmarks: BookmarkList = FIXTURE_BOOKMARKS;
  let list: ChatList = FIXTURE_LIST;
  const files = (kind: string, sort: string) => {
    const shown = FIXTURE_FILES.filter(
      (entry) => kind === "all" || entry.kind === kind
    );
    const sorted =
      sort === "name"
        ? shown.toSorted((left, right) =>
            byName(left.file.name, right.file.name)
          )
        : shown;
    return {
      files:
        sort === "size"
          ? sorted.toSorted(
              (left, right) => (right.file.size ?? 0) - (left.file.size ?? 0)
            )
          : sorted,
      members: SURFACE_MEMBERS,
    };
  };
  const saveBookmark = (bookmark: Bookmark) => {
    if (FAIL.test(bookmark.title)) {
      throw rejected("bookmarks", "Bookmarks are turned off for this channel.");
    }
    return bookmark;
  };
  return {
    fetchFiles: (_workspaceId, input) =>
      later(() => files(input.kind, input.sort)),
    fetchConversationFiles: (conversationId) =>
      later(() => ({
        files: FIXTURE_FILES.filter(
          (entry) => entry.conversationId === conversationId
        ).toSorted(
          (left, right) => right.sharedAt.getTime() - left.sharedAt.getTime()
        ),
        members: SURFACE_MEMBERS,
      })),
    fetchHuddles: () => later(() => FIXTURE_HUDDLES),
    fetchPins: (conversationId) => later(() => fixturePins(conversationId)),
    fetchBookmarks: () => later(() => bookmarks),
    addBookmark: (_conversationId, body) =>
      later(() => {
        const saved = saveBookmark(
          draftBookmark(ExternalId.make(`Bk${Date.now()}`), body)
        );
        bookmarks = { bookmarks: [...bookmarks.bookmarks, saved] };
        return saved;
      }),
    editBookmark: (_conversationId, bookmarkId, body) =>
      later(() => {
        const current = bookmarks.bookmarks.find(
          (entry) => entry.id === bookmarkId
        );
        if (current === undefined) {
          throw rejected("bookmarks", "That bookmark is gone.");
        }
        const saved = saveBookmark({
          ...current,
          title: body.title ?? current.title,
          url: body.url ?? current.url,
        });
        bookmarks = {
          bookmarks: bookmarks.bookmarks.map((entry) =>
            entry.id === bookmarkId ? saved : entry
          ),
        };
        return saved;
      }),
    removeBookmark: (_conversationId, bookmarkId) =>
      later(() => {
        bookmarks = {
          bookmarks: bookmarks.bookmarks.filter(
            (entry) => entry.id !== bookmarkId && entry.parentId !== bookmarkId
          ),
        };
      }),
    fetchCanvas: () => later(() => FIXTURE_CANVAS),
    fetchTabTitles: (_conversationId, fileIds) =>
      later(() =>
        Object.fromEntries(
          fileIds.map((fileId) => [fileId, FIXTURE_TAB_TITLES[fileId] ?? null])
        )
      ),
    connectCanvas: () => later(() => FIXTURE_CANVAS_DOCUMENT),
    fetchList: () =>
      later(() => {
        if (options.listsOff) {
          throw rejected(
            "lists",
            "Lists need a paid Slack plan. This workspace is on the free plan."
          );
        }
        return list;
      }),
    updateListItem: (_conversationId, _fileId, itemId, update) =>
      later(() => {
        if (update.cell._tag === "Text" && FAIL.test(update.cell.text)) {
          throw rejected("lists", "Slack didn't accept that value.");
        }
        list = {
          ...list,
          items: list.items.map((entry) =>
            entry.id === itemId
              ? {
                  ...entry,
                  cells: { ...entry.cells, [update.columnId]: update.cell },
                }
              : entry
          ),
        };
        const saved = list.items.find((entry) => entry.id === itemId);
        if (saved === undefined) {
          throw rejected("lists", "That item is gone.");
        }
        return saved;
      }),
    fileHref: (_workspaceId, fileId) => {
      if (fileId === SNIPPET_FILE.id) {
        return SNIPPET_HREF;
      }
      return options.brokenImages === true
        ? BROKEN_IMAGE_HREF
        : FIXTURE_IMAGE_HREF;
    },
  };
};
