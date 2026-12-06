import { DateTime, Schema } from "effect";

export const QueryTime = Schema.DateTimeUtc.pipe(
  Schema.filter((time) => {
    const year = DateTime.getPartUtc(time, "year");
    return (year >= 1 && year <= 9999) || "Use a time between years 1 and 9999";
  })
);
