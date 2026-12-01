import { contentOf } from "@avazal/schema/public/body";
import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { commentSourceOf } from "../comments/provider";
import { relayed } from "../tasks/relay";

export const PublicCommentsLive = HttpApiBuilder.group(
  PublicApi,
  "comments",
  (handlers) =>
    handlers
      .handle("list", ({ payload }) =>
        Effect.flatMap(commentSourceOf(payload.target), (source) =>
          source.list(payload, payload.thread)
        ).pipe(relayed)
      )
      .handle("create", ({ payload }) =>
        Effect.flatMap(commentSourceOf(payload.target), (source) =>
          source.create({
            content: contentOf(payload),
            anchor: payload.anchor,
            thread: payload.thread,
          })
        ).pipe(relayed)
      )
);
