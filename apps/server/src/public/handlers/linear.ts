import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { delegate } from "../delegate";
import { paginate, paginateCursor } from "../page";

const byName = {
  key: (entry: { readonly name: string; readonly id: string }) => [
    entry.name,
    entry.id,
  ],
  order: ["asc", "asc"],
} as const;

export const PublicLinearLive = HttpApiBuilder.group(
  PublicApi,
  "linear",
  (handlers) =>
    handlers
      .handle("status", () => delegate((api) => api.linearConnection.status()))
      .handle("teams", ({ payload }) =>
        paginate("linear.teams", payload, byName, (api) => api.linear.teams())
      )
      .handle("views", ({ payload }) =>
        paginate("linear.views", payload, byName, (api) => api.linear.views())
      )
      .handle("issues", ({ payload }) =>
        paginateCursor("linear.issues", payload, (api, cursor) =>
          api.linear
            .issues({
              urlParams: { team: payload.team, view: payload.view, cursor },
            })
            .pipe(
              Effect.map((page) => ({
                items: page.issues,
                nextCursor: page.nextCursor,
              }))
            )
        )
      )
      .handle("issue", ({ payload }) =>
        delegate((api) => api.linear.issue({ path: payload }))
      )
      .handle("create", ({ payload }) =>
        delegate((api) => api.linear.create({ payload }))
      )
      .handle("update", ({ payload: { key, ...update } }) =>
        delegate((api) => api.linear.update({ path: { key }, payload: update }))
      )
      .handle("comments", ({ payload }) =>
        paginateCursor("linear.comments", payload, (api, cursor) =>
          api.linear
            .comments({ path: { key: payload.key }, urlParams: { cursor } })
            .pipe(
              Effect.map((page) => ({
                items: page.comments,
                nextCursor: page.nextCursor,
              }))
            )
        )
      )
      .handle("comment", ({ payload: { key, body } }) =>
        delegate((api) =>
          api.linear.comment({ path: { key }, payload: { body } })
        )
      )
);
