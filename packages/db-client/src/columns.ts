import { customType } from "drizzle-orm/pg-core";

export const bytea = customType<{ data: Uint8Array; driverData: Buffer }>({
  dataType: () => "bytea",
  toDriver: (value) =>
    Buffer.from(value.buffer, value.byteOffset, value.length),
  fromDriver: (value) =>
    new Uint8Array(value.buffer, value.byteOffset, value.byteLength),
});

const INT_LIST = /-?\d+/g;

export const int4Array = customType<{
  data: number[];
  driverData: number[] | string;
}>({
  dataType: () => "int4[]",
  toDriver: (value) => `{${value.join(",")}}`,
  fromDriver: (value) =>
    typeof value === "string"
      ? Array.from(value.matchAll(INT_LIST), (match) => Number(match[0]))
      : value,
});
