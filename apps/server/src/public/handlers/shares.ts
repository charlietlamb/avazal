import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { shareOf, viewableKeyOf } from "../shares/viewable";
import { call, relayed } from "../tasks/relay";

export const PublicSharesLive = HttpApiBuilder.group(
  PublicApi,
  "shares",
  (handlers) =>
    handlers
      .handle("get", ({ payload: { target } }) =>
        Effect.gen(function* () {
          const viewableId = yield* viewableKeyOf(target);
          const share = yield* call((api) =>
            api.viewableShares.share({ path: { viewableId } })
          );
          return shareOf(target, share);
        }).pipe(relayed)
      )
      .handle("update", ({ payload: { target, shared } }) =>
        Effect.gen(function* () {
          const viewableId = yield* viewableKeyOf(target);
          if (!shared) {
            yield* call((api) =>
              api.viewableShares.disableShare({ path: { viewableId } })
            );
            return shareOf(target, null);
          }
          const share = yield* call((api) =>
            api.viewableShares.enableShare({ path: { viewableId } })
          );
          return shareOf(target, share);
        }).pipe(relayed)
      )
);
