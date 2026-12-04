import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { makeLinearAccess } from "./linear-access";

export const LinearApiLive = HttpApiBuilder.group(
  AvazalApi,
  "linear",
  (handlers) =>
    Effect.gen(function* () {
      const { provider, connected, issueOf } = yield* makeLinearAccess;
      return handlers
        .handle("teams", () =>
          connected("teams", ({ token }) => provider.teams(token))
        )
        .handle("views", () =>
          connected("views", ({ token }) => provider.views(token))
        )
        .handle("issue", ({ path: { key } }) =>
          connected("issue", ({ token }) => issueOf(token, key))
        );
    })
);
