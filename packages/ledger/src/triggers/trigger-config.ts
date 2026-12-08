import { ledgerSiteOrigin } from "@avazal/config";
import { Config, Duration, Option } from "effect";

export const EventTriggersOverride = Config.option(
  Config.boolean("LEDGER_EVENT_TRIGGERS")
);

export const EventTriggersEnabled = EventTriggersOverride.pipe(
  Config.map(Option.getOrElse(() => true))
);

export const TriggerConfig = Config.all({
  enabled: Config.boolean("LEDGER_TRIGGERS").pipe(Config.withDefault(true)),
  retries: Config.integer("LEDGER_TRIGGER_RETRIES").pipe(Config.withDefault(4)),
  backoff: Config.duration("LEDGER_TRIGGER_BACKOFF").pipe(
    Config.withDefault(Duration.seconds(1))
  ),
  site: ledgerSiteOrigin,
});
export type TriggerConfig = Config.Config.Success<typeof TriggerConfig>;
