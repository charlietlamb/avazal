import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { delegate } from "../delegate";
import { withMarkdown } from "../message-context";
import { paginateFrom } from "../page";

export const PublicFilesLive = HttpApiBuilder.group(
  PublicApi,
  "files",
  (handlers) =>
    handlers.handle("list", ({ payload }) => {
      const { workspaceId, conversationId } = payload;
      const urlParams = {
        kind: payload.kind ?? "all",
        sort: payload.sort ?? "recent",
        query: payload.query,
      };
      return paginateFrom(
        "files.list",
        payload,
        (api) =>
          conversationId === undefined
            ? api.chatSurfaces.files({ path: { workspaceId }, urlParams })
            : api.chatSurfaces.conversationFiles({
                path: { conversationId },
                urlParams,
              }),
        ({ files, members }) => [files, { members }]
      );
    })
);

export const PublicPinsLive = HttpApiBuilder.group(
  PublicApi,
  "pins",
  (handlers) =>
    handlers.handle("list", ({ payload }) =>
      paginateFrom(
        "pins.list",
        payload,
        (api) =>
          api.chatSurfaces.pins({
            path: { conversationId: payload.conversationId },
          }),
        ({ messages, members }) => [
          messages.map(withMarkdown(members)),
          { members },
        ]
      )
    )
);

export const PublicHuddlesLive = HttpApiBuilder.group(
  PublicApi,
  "huddles",
  (handlers) =>
    handlers.handle("list", ({ payload }) =>
      paginateFrom(
        "huddles.list",
        payload,
        (api) =>
          api.chatSurfaces.huddles({
            path: { workspaceId: payload.workspaceId },
          }),
        ({ live, recent, members }) => [
          [
            ...live.map((huddle) => ({ ...huddle, live: true })),
            ...recent.map((huddle) => ({ ...huddle, live: false })),
          ],
          { members },
        ]
      )
    )
);

export const PublicBookmarksLive = HttpApiBuilder.group(
  PublicApi,
  "bookmarks",
  (handlers) =>
    handlers
      .handle("list", ({ payload }) =>
        paginateFrom(
          "bookmarks.list",
          payload,
          (api) =>
            api.chatSurfaces.bookmarks({
              path: { conversationId: payload.conversationId },
            }),
          ({ bookmarks }) => [bookmarks, {}]
        )
      )
      .handle("add", ({ payload: { conversationId, ...bookmark } }) =>
        delegate((api) =>
          api.chatSurfaces.addBookmark({
            path: { conversationId },
            payload: bookmark,
          })
        )
      )
      .handle(
        "update",
        ({ payload: { conversationId, bookmarkId, ...patch } }) =>
          delegate((api) =>
            api.chatSurfaces.editBookmark({
              path: { conversationId, bookmarkId },
              payload: patch,
            })
          )
      )
      .handle("remove", ({ payload }) =>
        delegate((api) => api.chatSurfaces.removeBookmark({ path: payload }))
      )
);
