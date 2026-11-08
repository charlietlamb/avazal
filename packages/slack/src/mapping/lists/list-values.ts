import { EMPTY_VALUE, type FieldValue } from "@avazal/schema/tasks/tasks";
import { Option, Schema } from "effect";

const StringOrList = Schema.Union(Schema.String, Schema.Array(Schema.Unknown));
const NumberOrList = Schema.Union(Schema.Number, Schema.Array(Schema.Unknown));
const ListRecordValue = Schema.Record({
  key: Schema.String,
  value: Schema.Unknown,
});

const decodeStringOrList = Schema.decodeUnknownOption(StringOrList);
const decodeNumberOrList = Schema.decodeUnknownOption(NumberOrList);
const isString = Schema.is(Schema.String);
const isFiniteNumber = Schema.is(Schema.Finite);

export const strings = (value: unknown): readonly string[] =>
  Option.match(decodeStringOrList(value), {
    onNone: () => [],
    onSome: (decoded) =>
      isString(decoded)
        ? [decoded].filter((entry) => entry !== "")
        : decoded.filter(isString),
  });

export const numbers = (value: unknown): readonly number[] =>
  Option.match(decodeNumberOrList(value), {
    onNone: () => [],
    onSome: (decoded) =>
      (isFiniteNumber(decoded) ? [decoded] : decoded).filter(isFiniteNumber),
  });

export const record = (
  value: unknown
): Readonly<Record<string, unknown>> | null =>
  Option.getOrNull(Schema.decodeUnknownOption(ListRecordValue)(value));

export const orEmpty = <A>(
  values: readonly A[],
  make: (values: readonly A[]) => FieldValue
) => (values.length === 0 ? EMPTY_VALUE : make(values));
