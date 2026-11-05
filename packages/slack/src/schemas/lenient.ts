import { Option, Schema } from "effect";

export const lenient = <A, I>(schema: Schema.Schema<A, I>) => {
  const decode = Schema.decodeUnknownOption(schema);
  return Schema.transform(
    Schema.Unknown,
    Schema.NullOr(Schema.typeSchema(schema)),
    {
      strict: true,
      decode: (raw) => Option.getOrNull(decode(raw)),
      encode: (value) => value,
    }
  );
};

const numberOf = (raw: unknown): number | null => {
  const parsed =
    typeof raw === "string" && raw.trim() !== "" ? Number(raw) : raw;
  return typeof parsed === "number" && Number.isFinite(parsed) ? parsed : null;
};

/* Slack sends positions as numeric strings; anything else reads as unknown. */
export const LenientNumber = Schema.transform(
  Schema.Unknown,
  Schema.NullOr(Schema.Number),
  { strict: true, decode: numberOf, encode: (value) => value }
);

const positionsOf = (raw: unknown): Record<string, number> =>
  typeof raw === "object" && raw !== null && !Array.isArray(raw)
    ? Object.fromEntries(
        Object.entries(raw).flatMap(([viewId, value]) => {
          const position = numberOf(value);
          return position === null ? [] : [[viewId, position]];
        })
      )
    : {};

export const LenientPositions = Schema.transform(
  Schema.Unknown,
  Schema.Record({ key: Schema.String, value: Schema.Number }),
  { strict: true, decode: positionsOf, encode: (value) => value }
);
