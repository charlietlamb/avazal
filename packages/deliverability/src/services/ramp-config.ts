import { Config, Context, Layer, Option } from "effect";
import type { RampSettings } from "../domain/ramp";

export class RampConfig extends Context.Tag(
  "@avazal/deliverability/RampConfig"
)<RampConfig, RampSettings>() {}

export const RampConfigLive = Layer.effect(
  RampConfig,
  Config.all({
    startPerDay: Config.integer("RAMP_START_PER_DAY").pipe(
      Config.withDefault(20)
    ),
    weeklyGrowth: Config.number("RAMP_WEEKLY_GROWTH").pipe(
      Config.withDefault(1.2)
    ),
    weeks: Config.integer("RAMP_WEEKS").pipe(Config.withDefault(6)),
    workdayStartHour: Config.integer("RAMP_WORKDAY_START_HOUR").pipe(
      Config.withDefault(9)
    ),
    workdayEndHour: Config.integer("RAMP_WORKDAY_END_HOUR").pipe(
      Config.withDefault(17)
    ),
    workingDays: Config.array(Config.integer(), "RAMP_WORKING_DAYS").pipe(
      Config.withDefault([1, 2, 3, 4, 5])
    ),
    minGapMinutes: Config.option(Config.integer("RAMP_MIN_GAP_MINUTES")).pipe(
      Config.map(Option.getOrUndefined)
    ),
  })
);
