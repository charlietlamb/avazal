import { renderPicture } from "@avazal/auth/agents/pictures/render-picture";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { HttpApiBuilder, HttpServerResponse } from "@effect/platform";
import { Effect } from "effect";

export const AgentPicturesApiLive = HttpApiBuilder.group(
  AvazalApi,
  "agentPictures",
  (handlers) =>
    handlers.handle("render", ({ path }) =>
      Effect.sync(() =>
        HttpServerResponse.uint8Array(renderPicture(path.picture), {
          contentType: "image/png",
          headers: {
            "cache-control": "public, max-age=31536000, immutable",
            "x-content-type-options": "nosniff",
          },
        })
      ).pipe(
        Effect.withSpan("AgentPicturesApi.render"),
        Effect.annotateLogs(path)
      )
    )
);
