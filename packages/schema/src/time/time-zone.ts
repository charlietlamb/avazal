import { Option, Schema } from "effect";

const isKnownTimeZone = (zone: string) => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
};

export const isIanaTimeZone = (zone: string) =>
  (zone === "UTC" || zone.includes("/")) && isKnownTimeZone(zone);

export const ViewerTimeZone = Schema.String.pipe(
  Schema.filter(isKnownTimeZone, { message: () => "unknown time zone" })
);

export const OptionalViewerTimeZone = Schema.optionalToOptional(
  Schema.String,
  Schema.String,
  {
    decode: Option.filter(isKnownTimeZone),
    encode: (zone) => zone,
  }
);
