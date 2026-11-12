import { renderPicture } from "@avazal/auth/agents/pictures/render-picture";
import { AgentIdentities } from "@avazal/auth/repositories/agent-identities";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { HttpApiBuilder, HttpServerResponse } from "@effect/platform";
import { Effect, Option } from "effect";

export const AgentPicturesApiLive = HttpApiBuilder.group(
  AvazalApi,
  "agentPictures",
  (handlers) =>
    Effect.gen(function* () {
      const identities = yield* AgentIdentities;
      return handlers.handle("render", ({ path }) =>
        identities.photo(path.picture).pipe(
          Effect.map((photo) =>
            HttpServerResponse.uint8Array(
              Option.getOrElse(photo, () => renderPicture(path.picture)),
              {
                contentType: "image/png",
                headers: {
                  "cache-control": "public, max-age=31536000, immutable",
                  "x-content-type-options": "nosniff",
                },
              }
            )
          ),
          Effect.withSpan("AgentPicturesApi.render"),
          Effect.annotateLogs(path)
        )
      );
    })
);
