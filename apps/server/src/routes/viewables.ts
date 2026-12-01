import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import {
  HttpApiBuilder,
  HttpApiError,
  HttpApp,
  HttpServerResponse,
} from "@effect/platform";
import { type Cause, Effect, Layer } from "effect";
import { artifactItemResponse } from "../http/artifact-item";
import {
  SharedViewables,
  SharedViewablesLive,
} from "../viewables/shared-viewables";
import {
  ViewableSharing,
  ViewableSharingLive,
} from "../viewables/viewable-sharing";

const PUBLIC_HEADERS = {
  "cache-control": "no-store",
  "referrer-policy": "no-referrer",
  "x-robots-tag": "noindex, nofollow",
};

const notFound = <A, R>(
  effect: Effect.Effect<A, Cause.NoSuchElementException, R>
) =>
  Effect.catchTag(effect, "NoSuchElementException", () =>
    Effect.fail(new HttpApiError.NotFound())
  );

const publicly = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  HttpApp.appendPreResponseHandler((_, response) =>
    Effect.succeed(HttpServerResponse.setHeaders(response, PUBLIC_HEADERS))
  ).pipe(Effect.zipRight(effect));

const ViewableAccessApiLive = HttpApiBuilder.group(
  AvazalApi,
  "viewableAccess",
  (handlers) =>
    Effect.gen(function* () {
      const sharing = yield* ViewableSharing;
      return handlers
        .handle("access", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            sharing.access(member, path.viewableId)
          ).pipe(notFound, Effect.annotateLogs(path))
        )
        .handle("setLevel", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            sharing.setLevel(member, path.viewableId, payload.level)
          ).pipe(
            Effect.catchTags({
              LevelNotOffered: () => Effect.fail(new HttpApiError.Forbidden()),
              NoSuchElementException: () =>
                Effect.fail(new HttpApiError.NotFound()),
            }),
            Effect.annotateLogs({ ...path, level: payload.level })
          )
        )
        .handle("resetLink", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            sharing.resetLink(member, path.viewableId)
          ).pipe(notFound, Effect.annotateLogs(path))
        );
    })
);

const SharedViewablesApiLive = HttpApiBuilder.group(
  AvazalApi,
  "sharedViewables",
  (handlers) =>
    Effect.gen(function* () {
      const shared = yield* SharedViewables;
      return handlers
        .handle("viewable", ({ path }) =>
          shared.viewable(path.token).pipe(notFound, publicly)
        )
        .handle("item", ({ path, urlParams }) =>
          shared.item(path.token, path.index).pipe(
            Effect.map((body) =>
              artifactItemResponse(body, urlParams.download)
            ),
            notFound,
            publicly
          )
        )
        .handle("image", ({ path, urlParams }) =>
          shared.image(path.token, path.fileId, urlParams.variant).pipe(
            Effect.map(({ bytes, contentLength, contentType }) =>
              HttpServerResponse.stream(bytes, {
                contentType: contentType ?? undefined,
                headers: {
                  ...(contentLength === null
                    ? {}
                    : { "content-length": String(contentLength) }),
                  "x-content-type-options": "nosniff",
                },
              })
            ),
            notFound,
            publicly
          )
        );
    })
);

export const ViewablesApiLive = Layer.mergeAll(
  ViewableAccessApiLive,
  SharedViewablesApiLive
).pipe(
  Layer.provide(
    SharedViewablesLive.pipe(Layer.provideMerge(ViewableSharingLive))
  )
);
