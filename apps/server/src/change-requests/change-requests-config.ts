import { optionalRedacted, optionalString } from "@avazal/config";
import { Config, Context, Layer, Option, type Redacted } from "effect";

export interface RoutineCredentials {
  readonly id: string;
  readonly token: Redacted.Redacted;
}

export interface ChangeRequestsConfigShape {
  readonly apiUrl: string;
  readonly routine: Option.Option<RoutineCredentials>;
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
      apiUrl,
      routine: Option.all({ id, token }),
    }))
  )
);
