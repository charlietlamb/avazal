import { Schema } from "effect";
import { IsoDay } from "../time/iso-day";

export const FilterOp = Schema.Union(
  Schema.TaggedStruct("Is", { values: Schema.Array(Schema.String) }),
  Schema.TaggedStruct("IsNot", { values: Schema.Array(Schema.String) }),
  Schema.TaggedStruct("Contains", { text: Schema.String }),
  Schema.TaggedStruct("Empty", {}),
  Schema.TaggedStruct("NotEmpty", {}),
  Schema.TaggedStruct("Before", { date: IsoDay }),
  Schema.TaggedStruct("After", { date: IsoDay })
);
export type FilterOp = typeof FilterOp.Type;

export type FilterOpTag = FilterOp["_tag"];

export const Filter = Schema.Struct({
  fieldId: Schema.String.annotations({
    description: "The column the filter tests, a field id from lists_get.",
  }),
  op: FilterOp,
});
export type Filter = typeof Filter.Type;

export const isBlankText = (op: FilterOp) =>
  op._tag === "Contains" && op.text.trim() === "";

export const isComplete = ({ op }: Filter) =>
  !(
    ((op._tag === "Is" || op._tag === "IsNot") && op.values.length === 0) ||
    isBlankText(op)
  );
