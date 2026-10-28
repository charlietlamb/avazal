import { Schema } from "effect";

const Point = Schema.Struct({ label: Schema.String, value: Schema.Finite });
const Cartesian = Schema.Struct({
  type: Schema.Literal("line", "bar", "area"),
  series: Schema.Array(
    Schema.Struct({ name: Schema.String, data: Schema.Array(Point) })
  ),
  axis_config: Schema.Struct({
    categories: Schema.Array(Schema.String),
    x_label: Schema.optional(Schema.String),
    y_label: Schema.optional(Schema.String),
  }),
});
export const ChartSchema = Schema.Union(
  Cartesian,
  Schema.Struct({ type: Schema.Literal("pie"), segments: Schema.Array(Point) })
);
export type Chart = typeof ChartSchema.Type;
