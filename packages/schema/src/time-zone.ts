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

/* Deployed clients may send zones this runtime does not know; drop them so the server default applies. */
export const OptionalViewerTimeZone = Schema.optionalToOptional(
  Schema.String,
  Schema.String,
  {
    decode: Option.filter(isKnownTimeZone),
    encode: (zone) => zone,
  }
);
