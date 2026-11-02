import { Config, Context, Layer, Option, Redacted } from "effect";

export interface RoutineCredentials {
  readonly id: string;
  readonly token: Redacted.Redacted;
}

export interface ChangeRequestsConfigShape {
  readonly apiUrl: string;
  readonly organizationIds: ReadonlySet<string>;
  readonly routine: Option.Option<RoutineCredentials>;
}

export class ChangeRequestsConfig extends Context.Tag(
  "@avazal/server/ChangeRequestsConfig"
)<ChangeRequestsConfig, ChangeRequestsConfigShape>() {}

const filled = (value: string) => value.trim().length > 0;

export const ChangeRequestsConfigLive = Layer.effect(
  ChangeRequestsConfig,
  Config.all({
    apiUrl: Config.string("CLAUDE_ROUTINE_API_URL").pipe(
      Config.withDefault("https://api.anthropic.com")
    ),
    id: Config.option(Config.string("CLAUDE_ROUTINE_ID")).pipe(
      Config.map(Option.filter(filled))
    ),
    token: Config.option(Config.redacted("CLAUDE_ROUTINE_TOKEN")).pipe(
      Config.map(Option.filter((token) => filled(Redacted.value(token))))
    ),
    organizationIds: Config.array(
      Config.string(),
      "CHANGE_REQUESTS_ORGANIZATION_IDS"
    ).pipe(Config.withDefault([])),
  }).pipe(
    Config.map(({ apiUrl, id, token, organizationIds }) => ({
      apiUrl,
      routine: Option.all({ id, token }),
      organizationIds: new Set(organizationIds.map((value) => value.trim())),
    }))
  )
);
