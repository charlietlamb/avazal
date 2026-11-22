import { Database } from "@avazal/db/client";
import { user } from "@avazal/db/schema";
import {
  type IssueScope,
  LinearProvider,
} from "@avazal/linear/linear-provider";
import { LinearConnections } from "@avazal/linear/repositories/linear-connections";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import type { LinearIssueKey } from "@avazal/schema/linear/linear";
import type { LinearIssuesQuery } from "@avazal/schema/linear/linear-api";
import { CurrentMember, type Member } from "@avazal/schema/principal";
import { HttpApiBuilder, HttpApiError } from "@effect/platform";
import { eq } from "drizzle-orm";
import { Array as Arr, Effect, type Redacted } from "effect";
import { orLinearHttpError } from "./linear-http-error";

type Token = Redacted.Redacted<string>;

export const LinearApiLive = HttpApiBuilder.group(
  AvazalApi,
  "linear",
  (handlers) =>
    Effect.gen(function* () {
      const db = yield* Database;
      const provider = yield* LinearProvider;
      const connections = yield* LinearConnections;

      const connected = <A, E>(
        name: string,
        read: (token: Token, member: Member) => Effect.Effect<A, E>
      ) =>
        Effect.gen(function* () {
          const member = yield* CurrentMember;
          const access = yield* connections
            .access(member.organizationId)
            .pipe(
              Effect.flatMap(
                Effect.orElseFail(() => new HttpApiError.NotFound())
              )
            );
          return yield* read(access.token, member);
        }).pipe(orLinearHttpError, Effect.withSpan(`Linear.${name}`));

      const profileOf = (member: Member) =>
        Effect.promise(() =>
          db
            .select({ name: user.name, email: user.email, image: user.image })
            .from(user)
            .where(eq(user.id, member.userId))
        ).pipe(
          Effect.flatMap(Arr.head),
          Effect.orElseFail(() => new HttpApiError.NotFound())
        );

      const scopeOf = (
        query: LinearIssuesQuery,
        member: Member
      ): Effect.Effect<IssueScope, HttpApiError.NotFound> => {
        if (query.team !== undefined) {
          return Effect.succeed({ _tag: "Team", teamId: query.team });
        }
        if (query.view !== undefined) {
          return Effect.succeed({ _tag: "View", viewId: query.view });
        }
        return Effect.map(profileOf(member), ({ email }) => ({
          _tag: "Assignee",
          email,
        }));
      };

      const issueOf = (token: Token, key: LinearIssueKey) =>
        provider
          .issues(token, { _tag: "Keys", keys: [key] })
          .pipe(
            Effect.flatMap(({ issues }) =>
              Effect.orElseFail(
                Arr.head(issues),
                () => new HttpApiError.NotFound()
              )
            )
          );

      return handlers
        .handle("teams", () => connected("teams", provider.teams))
        .handle("views", () => connected("views", provider.views))
        .handle("issues", ({ urlParams }) =>
          connected("issues", (token, member) =>
            Effect.flatMap(scopeOf(urlParams, member), (scope) =>
              provider.issues(token, scope, urlParams.cursor)
            )
          )
        )
        .handle("issue", ({ path: { key } }) =>
          connected("issue", (token) => issueOf(token, key))
        )
        .handle("update", ({ path: { key }, payload }) =>
          connected("update", (token) =>
            Effect.flatMap(issueOf(token, key), ({ id }) =>
              provider.update(token, id, payload)
            )
          )
        )
        .handle("comments", ({ path: { key }, urlParams }) =>
          connected("comments", (token) =>
            Effect.flatMap(issueOf(token, key), ({ id }) =>
              provider.comments(token, id, urlParams.cursor)
            )
          )
        )
        .handle("comment", ({ path: { key }, payload }) =>
          connected("comment", (token, member) =>
            Effect.all([issueOf(token, key), profileOf(member)]).pipe(
              Effect.flatMap(([{ id }, { name, image }]) =>
                provider.comment(token, id, payload.body, {
                  name,
                  avatarUrl: image,
                })
              )
            )
          )
        );
    })
);
