import {
  LocalRunSettingsRepository,
  LocalRunSettingsRepositoryLive,
} from "@avazal/agents/repositories/local-run-settings";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder } from "@effect/platform";
import { Effect, Layer } from "effect";

export const LocalRunSettingsApiLive = HttpApiBuilder.group(
  AvazalApi,
  "localRunSettings",
  (handlers) =>
    Effect.gen(function* () {
      const settings = yield* LocalRunSettingsRepository;
      return handlers
        .handle("get", () => Effect.flatMap(CurrentMember, settings.get))
        .handle("put", ({ payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            settings.put(member, payload)
          )
        );
    })
).pipe(Layer.provide(LocalRunSettingsRepositoryLive));
