import { Schema } from "effect";

export const Exclusive = <Fields extends Schema.Struct.Fields>(
  fields: Fields
) =>
  Schema.Struct(fields).annotations({
    parseOptions: { onExcessProperty: "error" },
  });
