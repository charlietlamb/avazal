import { Schema } from "effect";

export const USAGE_DAYS = 30;
export const TRIGGER_USAGE_METER = "triggers";

export const Meter = Schema.Literal(
  "events",
  "bytes",
  "runs",
  "fit",
  "links",
  "asks"
);
export type Meter = typeof Meter.Type;

const MeterUsage = Schema.Struct({
  meter: Meter,
  quantity: Schema.NonNegativeInt,
  spentUsd: Schema.NonNegative,
});

export const Usage = Schema.Struct({
  since: Schema.DateTimeUtc,
  meters: Schema.Array(MeterUsage).pipe(Schema.maxItems(Meter.literals.length)),
});
export type Usage = typeof Usage.Type;
