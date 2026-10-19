import { Config, Context, Effect, Layer } from "effect";

export interface DevSandboxShape {
  readonly enabled: boolean;
}

export class DevSandbox extends Context.Tag("@avazal/server/DevSandbox")<
  DevSandbox,
  DevSandboxShape
>() {}

export const DevSandboxLive = Layer.effect(
  DevSandbox,
  Effect.gen(function* () {
    const requested = yield* Config.boolean("DEV_SANDBOX").pipe(
      Config.withDefault(false)
    );
    const environment = yield* Config.string("NODE_ENV").pipe(
      Config.withDefault("development")
    );
    if (requested && environment === "production") {
      yield* Effect.logError("DEV_SANDBOX refused in production");
      return { enabled: false };
    }
    if (requested) {
      yield* Effect.logWarning("dev sandbox enabled");
    }
    return { enabled: requested };
  })
);
