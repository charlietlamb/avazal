import { Database } from "@avazal/db/client";
import { user } from "@avazal/db/schema";
import {
  type IssueScope,
  LinearProvider,
} from "@avazal/linear/linear-provider";
import {
  type LinearAccess,
  LinearConnections,
} from "@avazal/linear/repositories/linear-connections";
import type { LinearIssueKey } from "@avazal/schema/linear/linear";
import { CurrentMember, type Member } from "@avazal/schema/principal";
import { HttpApiError } from "@effect/platform";
import { eq } from "drizzle-orm";
import { Array as Arr, Effect, type Redacted } from "effect";
import { orLinearHttpError } from "./linear-http-error";

type Token = Redacted.Redacted<string>;

export const makeLinearAccess = Effect.gen(function* () {
  const db = yield* Database;
  const provider = yield* LinearProvider;
  const connections = yield* LinearConnections;

  const connected = <A, E>(
    name: string,
    read: (access: LinearAccess, member: Member) => Effect.Effect<A, E>
  ) =>
    Effect.gen(function* () {
      const member = yield* CurrentMember;
      const access = yield* connections
        .access(member.organizationId)
        .pipe(
          Effect.flatMap(Effect.orElseFail(() => new HttpApiError.NotFound()))
        );
      return yield* read(access, member);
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

  const actorOf = (member: Member) =>
    Effect.map(profileOf(member), ({ name, image }) => ({
      name,
      avatarUrl: image,
    }));

  const mine = (member: Member) =>
    Effect.map(
      profileOf(member),
      ({ email }): IssueScope => ({ _tag: "Assignee", email })
    );

  const issueOf = (token: Token, key: LinearIssueKey) =>
    provider
      .issues(token, { _tag: "Keys", keys: [key] })
      .pipe(
        Effect.flatMap(({ issues }) =>
          Effect.orElseFail(Arr.head(issues), () => new HttpApiError.NotFound())
        )
      );

  return { provider, connected, actorOf, mine, issueOf };
});
