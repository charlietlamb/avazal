import type {
  OAuthSecret,
  Secret,
} from "@avazal/schema/agents/connections/secret";
import { Effect, Match } from "effect";
import { routineRoute } from "./claude/routine-route";
import type { Harness, TokenSource } from "./harness";

export type OAuthTokens = (secret: OAuthSecret) => Effect.Effect<TokenSource>;

export const issuedToken: OAuthTokens = (secret) =>
  Effect.succeed(Effect.succeed(secret.accessToken));

export const clientOf = (
  harness: Harness,
  secret: Secret,
  oauth: OAuthTokens
) =>
  Match.valueTags(secret, {
    Key: ({ key }) => harness.http(Effect.succeed(key)),
    OAuth: (granted) => Effect.flatMap(oauth(granted), harness.http),
    Routine: routineRoute,
  });
