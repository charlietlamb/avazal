import { Schema } from "effect";
import { EventId } from "./ids";
import { Format } from "./ledger-event";

export const EventQuery = Schema.Struct({
  id: EventId,
  format: Schema.optionalWith(Format, { default: () => "concise" }),
});
export type EventQuery = typeof EventQuery.Type;
