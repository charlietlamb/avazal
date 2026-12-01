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
          const access = yield* call((api) =>
            api.viewableAccess.access({ path: { viewableId } })
          );
          return shareOf(target, access.share);
        }).pipe(relayed)
      )
      .handle("update", ({ payload: { target, shared } }) =>
        Effect.gen(function* () {
          const viewableId = yield* viewableKeyOf(target);
          const current = yield* call((api) =>
            api.viewableAccess.access({ path: { viewableId } })
          );
          if (shared === (current.level === "public")) {
            return shareOf(target, current.share);
          }
          const access = yield* call((api) =>
            api.viewableAccess.setLevel({
              path: { viewableId },
              payload: { level: shared ? "public" : "org" },
            })
          );
          return shareOf(target, access.share);
        }).pipe(relayed)
      )
);
