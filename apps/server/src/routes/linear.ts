import { Database } from "@avazal/db/client";
import { user } from "@avazal/db/schema";
import type { LinearError } from "@avazal/linear/linear-errors";
import { type IssueScope, LinearProvider } from "@avazal/linear/linear-provider";
import { LinearConnections } from "@avazal/linear/repositories/linear-connections";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import type { LinearIssuesQuery } from "@avazal/schema/linear/linear-api";
import { CurrentMember, type Member } from "@avazal/schema/principal";
import { HttpApiBuilder, HttpApiError } from "@effect/platform";
import { eq } from "drizzle-orm";
import { Array as Arr, Effect, type Redacted } from "effect";
import { linearHttpError } from "./linear-http-error";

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
        read: (token: Token, member: Member) => Effect.Effect<A, LinearError | E>
      ) =>
        Effect.gen(function* () {
          const member = yield* CurrentMember;
          const access = yield* connections.access(member.organizationId).pipe(
            Effect.mapError(linearHttpError),
            Effect.flatten,
            Effect.catchTag("NoSuchElementException", () =>
              Effect.fail(new HttpApiError.NotFound())
            )
          );
          return yield* read(access.token, member).pipe(
            Effect.catchIf(
              (error): error is LinearError =>
                typeof error === "object" &&
                error !== null &&
                "_tag" in error &&
                String(error._tag).startsWith("Linear"),
              (error) => Effect.fail(linearHttpError(error))
            )
          );
        }).pipe(Effect.withSpan(`Linear.${name}`));

      const emailOf = (member: Member) =>
        Effect.promise(() =>
          db
            .select({ email: user.email })
            .from(user)
            .where(eq(user.id, member.userId))
        ).pipe(
          Effect.flatMap(Arr.head),
          Effect.orElseFail(() => new HttpApiError.NotFound()),
          Effect.map(({ email }) => email)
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
        return Effect.map(emailOf(member), (email) => ({
          _tag: "Assignee",
          email,
        }));
      };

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
          connected("issue", (token) =>
            provider.issues(token, { _tag: "Keys", keys: [key] }).pipe(
              Effect.flatMap(({ issues }) => Arr.head(issues)),
              Effect.catchTag("NoSuchElementException", () =>
                Effect.fail(new HttpApiError.NotFound())
              )
            )
          )
        );
    })
);
