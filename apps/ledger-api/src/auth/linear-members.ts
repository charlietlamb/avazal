import type { RosterEntry } from "@avazal/ledger/identity/match/store/roster";
import { Effect, Schema } from "effect";
import { linearGraphql } from "./linear-provider";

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
    }),
  }),
});

export const linearMembers = (token: string, apiOrigin: string) =>
  linearGraphql(
    token,
    apiOrigin,
    "{ users(first: 250) { nodes { id name displayName email avatarUrl active } } }"
  ).pipe(
    Effect.flatMap(Schema.decodeUnknown(Members)),
    Effect.map(({ data }) =>
      data.users.nodes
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
