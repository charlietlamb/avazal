import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { delegate } from "../delegate";

export const PublicSharesLive = HttpApiBuilder.group(
  PublicApi,
  "shares",
  (handlers) =>
    handlers
      .handle("get", ({ payload }) =>
        delegate((api) => api.viewableShares.share({ path: payload }))
      )
      .handle("enable", ({ payload }) =>
        delegate((api) => api.viewableShares.enableShare({ path: payload }))
      )
      .handle("disable", ({ payload }) =>
        delegate((api) => api.viewableShares.disableShare({ path: payload }))
      )
);
