import { optionalRedacted, optionalString } from "@avazal/config";
import type { HopliteThreadTarget } from "@avazal/harnesses/hoplite/hoplite-thread-route";
import { Config, Context, Layer, Option } from "effect";

export interface ChangeRequestsConfigShape {
  readonly hoplite: Option.Option<HopliteThreadTarget>;
}

export class ChangeRequestsConfig extends Context.Tag(
  "@avazal/server/ChangeRequestsConfig"
)<ChangeRequestsConfig, ChangeRequestsConfigShape>() {}

export const ChangeRequestsConfigLive = Layer.effect(
  ChangeRequestsConfig,
  Config.all({
    apiUrl: Config.string("HOPLITE_API_URL").pipe(
      Config.withDefault("https://api.hoplite.sh")
    ),
    key: optionalRedacted("HOPLITE_CHANGE_REQUESTS_KEY"),
    projectId: optionalString("HOPLITE_CHANGE_REQUESTS_PROJECT_ID"),
  }).pipe(
    Config.map(({ apiUrl, key, projectId }) => ({
      hoplite: Option.map(Option.all({ key, projectId }), (target) => ({
        ...target,
        apiUrl,
      })),
    }))
  )
);
