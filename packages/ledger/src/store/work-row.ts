import { Schema } from "effect";
import { Instant, Nullable } from "./event-columns";
import { HeadlineRow } from "./work-headline-repository";

export const WorkRow = Schema.Struct({
  id: Schema.String,
  state: Schema.String,
  anchor: Nullable(Schema.String),
  merged_into: Nullable(Schema.String),
  opened_at: Instant,
  last_at: Instant,
  ...HeadlineRow.fields,
});
export type WorkRow = typeof WorkRow.Type;

export const itemOf = (row: WorkRow) => ({
  id: row.id,
  state: row.state,
  anchor: row.anchor,
  mergedInto: row.merged_into,
  openedAt: row.opened_at.toISOString(),
  lastAt: row.last_at.toISOString(),
});
