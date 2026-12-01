import type { Bookmark } from "@avazal/schema/chat/surfaces";
import { Unsupported } from "@avazal/schema/public/errors";
import type { PublicLink } from "@avazal/schema/public/links";
import { Effect } from "effect";
import { expectTarget } from "../target";
import { call } from "../tasks/relay";
import type { LinkSource } from "./model";

const linkOf = (from: string, bookmark: Bookmark): PublicLink => ({
  id: bookmark.id,
  url: bookmark.url,
  source: "slack",
  from,
  to: null,
  title: bookmark.title,
  emoji: bookmark.emoji,
  kind: null,
});

const conversationOf = (from: string) =>
  Effect.map(
    expectTarget(
      from,
      ["Conversation"],
      "a conversation (chcv_…) for bookmarks"
    ),
    ({ conversationId }) => conversationId
  );

export const bookmarks: LinkSource = {
  list: (from) =>
    Effect.gen(function* () {
      const conversationId = yield* conversationOf(from);
      const { bookmarks: found } = yield* call((api) =>
        api.chatSurfaces.bookmarks({ path: { conversationId } })
      );
      return found.map((bookmark) => linkOf(from, bookmark));
    }),
  create: ({ from, url, title, emoji }) =>
    Effect.gen(function* () {
      const conversationId = yield* conversationOf(from);
      if (url === undefined) {
        return yield* new Unsupported({ message: "A bookmark needs url." });
      }
      const bookmark = yield* call((api) =>
        api.chatSurfaces.addBookmark({
          path: { conversationId },
          payload: {
            url,
            title: title ?? url,
            ...(emoji === undefined ? {} : { emoji }),
          },
        })
      );
      return linkOf(from, bookmark);
    }),
  update: (from, bookmarkId, patch) =>
    Effect.gen(function* () {
      const conversationId = yield* conversationOf(from);
      const bookmark = yield* call((api) =>
        api.chatSurfaces.editBookmark({
          path: { conversationId, bookmarkId: bookmarkId as never },
          payload: patch,
        })
      );
      return linkOf(from, bookmark);
    }),
  remove: (from, bookmarkId) =>
    Effect.gen(function* () {
      const conversationId = yield* conversationOf(from);
      yield* call((api) =>
        api.chatSurfaces.removeBookmark({
          path: { conversationId, bookmarkId: bookmarkId as never },
        })
      );
    }),
};
