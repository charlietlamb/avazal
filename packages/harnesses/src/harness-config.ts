import { Config, Effect } from "effect";

export const vendorSetting = (name: string, fallback: string) =>
  Config.string(name).pipe(Config.withDefault(fallback), Effect.orDie);
