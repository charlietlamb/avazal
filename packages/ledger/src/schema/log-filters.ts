import { Schema } from "effect";
import { PublicKind } from "../api/sources/wire-kinds";
import { PersonId } from "./ids";

export const LogFilters = {
  person: Schema.optional(Schema.Array(PersonId).pipe(Schema.maxItems(20))),
  sourceKind: Schema.optional(
    Schema.Array(PublicKind).pipe(Schema.maxItems(10))
  ),
};
export type LogFilter = Schema.Struct.Type<typeof LogFilters>;
