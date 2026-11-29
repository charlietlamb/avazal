import { routineFireUrl } from "@avazal/agents/harness/claude/routine-route";
import { optionalRedacted, optionalString } from "@avazal/config";
import type { RoutineSecret } from "@avazal/schema/agents/connections/secret";
import { Config, Context, Layer, Option } from "effect";

export interface ChangeRequestsConfigShape {
  readonly routine: Option.Option<RoutineSecret>;
}

export class ChangeRequestsConfig extends Context.Tag(
  "@avazal/server/ChangeRequestsConfig"
)<ChangeRequestsConfig, ChangeRequestsConfigShape>() {}

export const ChangeRequestsConfigLive = Layer.effect(
  ChangeRequestsConfig,
  Config.all({
    apiUrl: Config.string("CLAUDE_ROUTINE_API_URL").pipe(
      Config.withDefault("https://api.anthropic.com")
    ),
    id: optionalString("CLAUDE_ROUTINE_ID"),
    token: optionalRedacted("CLAUDE_ROUTINE_TOKEN"),
  }).pipe(
    Config.map(({ apiUrl, id, token }) => ({
      routine: Option.map(
        Option.all({ id, token }),
        (routine): RoutineSecret => ({
          _tag: "Routine",
          fireUrl: routineFireUrl(apiUrl, routine.id),
          token: routine.token,
        })
      ),
    }))
  )
);
