import type { RosterEntry } from "@avazal/ledger/identity/match/store/roster";
import { Effect, Option, Schema, Stream } from "effect";
import { linearGraphql } from "./linear-provider";

const MAX_PAGES = 20;

const Members = Schema.Struct({
  data: Schema.Struct({
    users: Schema.Struct({
      nodes: Schema.Array(
        Schema.Struct({
          id: Schema.NonEmptyString,
          name: Schema.String,
          displayName: Schema.String,
          email: Schema.NullishOr(Schema.String),
          avatarUrl: Schema.NullishOr(Schema.String),
          active: Schema.Boolean,
        })
      ),
      pageInfo: Schema.Struct({
        hasNextPage: Schema.Boolean,
        endCursor: Schema.NullishOr(Schema.String),
      }),
    }),
  }),
});

const page = (token: string, apiOrigin: string, after: string | null) =>
  linearGraphql(
    token,
    apiOrigin,
    `{ users(first: 250, after: ${JSON.stringify(after)}) { nodes { id name displayName email avatarUrl active } pageInfo { hasNextPage endCursor } } }`
  ).pipe(
    Effect.flatMap(Schema.decodeUnknown(Members)),
    Effect.map(({ data: { users } }) => users)
  );

export const linearMembers = (token: string, apiOrigin: string) =>
  Stream.paginateEffect(null as string | null, (after) =>
    Effect.map(page(token, apiOrigin, after), ({ nodes, pageInfo }) => [
      nodes,
      Option.fromNullable(
        pageInfo.hasNextPage ? pageInfo.endCursor : undefined
      ),
    ])
  ).pipe(
    Stream.take(MAX_PAGES),
    Stream.runCollect,
    Effect.map((pages) =>
      [...pages]
        .flat()
        .filter((user) => user.active)
        .map(
          (user): RosterEntry => ({
            actor: `linear:user:${user.id}`,
            contact: {
              names: [...new Set([user.name, user.displayName])],
              emails: user.email ? [user.email] : [],
              ...(user.avatarUrl ? { image: user.avatarUrl } : {}),
            },
          })
        )
    ),
    Effect.withSpan("LedgerLinear.members")
  );
