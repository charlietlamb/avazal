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
  ViewableShares,
  ViewableSharesLive,
} from "../viewables/viewable-shares";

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

const ViewableSharesApiLive = HttpApiBuilder.group(
  AvazalApi,
  "viewableShares",
  (handlers) =>
    Effect.gen(function* () {
      const shares = yield* ViewableShares;
      return handlers
        .handle("share", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            shares.current(member, path.viewableId)
          ).pipe(notFound, Effect.annotateLogs(path))
        )
        .handle("enableShare", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            shares.enable(member, path.viewableId)
          ).pipe(notFound, Effect.annotateLogs(path))
        )
        .handle("disableShare", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            shares.disable(member, path.viewableId)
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
        );
    })
);

export const ViewablesApiLive = Layer.mergeAll(
  ViewableSharesApiLive,
  SharedViewablesApiLive
).pipe(
  Layer.provide(
    SharedViewablesLive.pipe(Layer.provideMerge(ViewableSharesLive))
  )
);
