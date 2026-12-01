import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { delegate } from "../delegate";
import { commentPage } from "../list-comments";
import { contentOf } from "../message-context";

export const PublicListItemsLive = HttpApiBuilder.group(
  PublicApi,
  "listItems",
  (handlers) =>
    handlers
      .handle("item_create", ({ payload: { values, ...path } }) =>
        delegate((api) =>
          api.chatSurfaces.createTask({ path, payload: { values } })
        )
      )
      .handle("item_update", ({ payload: { fieldId, value, ...path } }) =>
        delegate((api) =>
          api.chatSurfaces.updateTask({ path, payload: { fieldId, value } })
        )
      )
      .handle("item_delete", ({ payload }) =>
        delegate((api) => api.chatSurfaces.deleteTask({ path: payload }))
      )
      .handle("item_comments", ({ payload }) =>
        commentPage("lists.item_comments", payload)
      )
      .handle("item_comment", ({ payload: { text, content, ...path } }) =>
        delegate((api) =>
          api.chatSurfaces.commentOnTask({
            path,
            payload: { content: contentOf({ text, content }) },
          })
        )
      )
);
