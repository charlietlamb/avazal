import { Config } from "effect";

export const TriggerConfig = Config.all({
  enabled: Config.boolean("LEDGER_TRIGGERS").pipe(Config.withDefault(true)),
  retries: Config.integer("LEDGER_TRIGGER_RETRIES").pipe(Config.withDefault(4)),
});
export type TriggerConfig = Config.Config.Success<typeof TriggerConfig>;
