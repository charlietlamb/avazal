import { AvazalApi } from "@avazal/schema/api/avazal-api";
import type { LinearIssuesQuery } from "@avazal/schema/linear/linear-api";
import type { Member } from "@avazal/schema/principal";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { makeLinearAccess } from "./linear-access";

export const LinearApiLive = HttpApiBuilder.group(
  AvazalApi,
  "linear",
  (handlers) =>
    Effect.gen(function* () {
      const { provider, connected, actorOf, mine, issueOf } =
        yield* makeLinearAccess;

      const scopeOf = (query: LinearIssuesQuery, member: Member) => {
        if (query.team !== undefined) {
          return Effect.succeed({ _tag: "Team" as const, teamId: query.team });
        }
        if (query.view !== undefined) {
          return Effect.succeed({ _tag: "View" as const, viewId: query.view });
        }
        return mine(member);
      };

      return handlers
        .handle("teams", () =>
          connected("teams", ({ token }) => provider.teams(token))
        )
        .handle("views", () =>
          connected("views", ({ token }) => provider.views(token))
        )
        .handle("issues", ({ urlParams }) =>
          connected("issues", ({ token }, member) =>
            Effect.flatMap(scopeOf(urlParams, member), (scope) =>
              provider.issues(token, scope, urlParams.cursor)
            )
          )
        )
        .handle("create", ({ payload }) =>
          connected("create", ({ token }, member) =>
            Effect.flatMap(actorOf(member), (actor) =>
              provider.create(token, payload, actor)
            )
          )
        )
        .handle("issue", ({ path: { key } }) =>
          connected("issue", ({ token }) => issueOf(token, key))
        )
        .handle("update", ({ path: { key }, payload }) =>
          connected("update", ({ token }) =>
            Effect.flatMap(issueOf(token, key), ({ id }) =>
              provider.update(token, id, payload)
            )
          )
        )
        .handle("comments", ({ path: { key }, urlParams }) =>
          connected("comments", ({ token }) =>
            Effect.flatMap(issueOf(token, key), ({ id }) =>
              provider.comments(token, id, urlParams.cursor)
            )
          )
        )
        .handle("comment", ({ path: { key }, payload }) =>
          connected("comment", ({ token }, member) =>
            Effect.all([issueOf(token, key), actorOf(member)]).pipe(
              Effect.flatMap(([{ id }, actor]) =>
                provider.comment(token, id, payload.body, actor)
              )
            )
          )
        );
    })
);
