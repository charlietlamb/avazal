import type { RoutineSecret } from "@avazal/schema/agents/connections/secret";
import { HttpClient, HttpClientRequest } from "@effect/platform";
import { Effect, Option, Schema } from "effect";
import type { HarnessClient } from "../harness";
import { harnessError } from "../harness-error";
import { bearer, vendorHttp } from "../vendor-http";
import { ANTHROPIC_VERSION } from "./claude";

const ROUTINE_BETA = "experimental-cc-routine-2026-04-01";
const FIRE_URL =
  /^https:\/\/api\.anthropic\.com\/v1\/claude_code\/routines\/(trig_[\w-]+)\/fire$/;

const Fired = Schema.Struct({
  claude_code_session_id: Schema.String,
  claude_code_session_url: Schema.String,
});

export const routineFireUrl = (apiUrl: string, routineId: string) =>
  `${apiUrl}/v1/claude_code/routines/${encodeURIComponent(routineId)}/fire`;

export const routineIdOf = (fireUrl: string) =>
  Option.fromNullable(FIRE_URL.exec(fireUrl)?.[1]);

export const routineRoute = ({ fireUrl, token }: RoutineSecret) =>
  Effect.map(HttpClient.HttpClient, (http): HarnessClient => {
    const api = vendorHttp(http, {
      vendor: "Claude routine",
      baseUrl: fireUrl,
      headers: {
        "anthropic-version": ANTHROPIC_VERSION,
        "anthropic-beta": ROUTINE_BETA,
      },
      token: Effect.succeed(token),
      authorize: bearer,
    });
    return {
      probe: Option.match(routineIdOf(fireUrl), {
        onNone: () =>
          Effect.fail(
            harnessError(
              "rejected",
              "That is not a Claude routine URL. Copy the API trigger URL from the routine on claude.ai."
            )
          ),
        onSome: (routineId) =>
          Effect.succeed({ principal: routineId, targets: [] }),
      }),
      start: ({ prompt }) =>
        api
          .json(
            HttpClientRequest.post("").pipe(
              HttpClientRequest.bodyUnsafeJson({ text: prompt })
            ),
            Fired
          )
          .pipe(
            Effect.map((fired) => ({
              id: fired.claude_code_session_id,
              url: fired.claude_code_session_url,
            })),
            Effect.withSpan("ClaudeRoutine.start")
          ),
    };
  });
