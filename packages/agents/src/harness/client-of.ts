import type { Secret } from "@avazal/schema/agents/connections/secret";
import { Effect, Match } from "effect";
import { routineRoute } from "./claude/routine-route";
import type { Harness } from "./harness";

export const clientOf = (harness: Harness, secret: Secret) =>
  Match.valueTags(secret, {
    Key: ({ key }) => harness.http(Effect.succeed(key)),
    OAuth: ({ accessToken }) => harness.http(Effect.succeed(accessToken)),
    Routine: routineRoute,
  });
