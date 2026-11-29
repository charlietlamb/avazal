import { Artifacts } from "@avazal/agents/services/artifacts";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import {
  HttpApiBuilder,
  HttpApiError,
  HttpServerResponse,
} from "@effect/platform";
import { Effect, Option } from "effect";
import {
  contentDisposition,
  SANDBOXED_FILE_HEADERS,
} from "../../http/content-disposition";

export const AgentArtifactsApiLive = HttpApiBuilder.group(
  AvazalApi,
  "agentArtifacts",
  (handlers) =>
    Effect.gen(function* () {
      const artifacts = yield* Artifacts;
      return handlers.handle("item", ({ path, urlParams }) =>
        Effect.gen(function* () {
          const found = yield* artifacts.body(
            yield* CurrentMember,
            path.artifactId,
            path.index
          );
          if (Option.isNone(found)) {
            return yield* new HttpApiError.NotFound();
          }
          const { bytes, item } = found.value;
          return HttpServerResponse.uint8Array(bytes, {
            contentType: item.mimeType,
            headers: {
              "cache-control": "private, max-age=604800, immutable",
              "content-disposition": contentDisposition(
                urlParams.download === "1" ? "attachment" : "inline",
                item.name
              ),
              ...SANDBOXED_FILE_HEADERS,
            },
          });
        }).pipe(
          Effect.withSpan("AgentArtifactsApi.item"),
          Effect.annotateLogs(path)
        )
      );
    })
);
