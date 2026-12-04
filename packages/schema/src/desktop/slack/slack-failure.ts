import { Schema } from "effect";

const failure = {
  reason: Schema.String,
  method: Schema.optional(Schema.String),
};

export class SlackNotDone extends Schema.TaggedError<SlackNotDone>()(
  "SlackNotDone",
  failure
) {}

export class SlackUnconfirmed extends Schema.TaggedError<SlackUnconfirmed>()(
  "SlackUnconfirmed",
  failure
) {}

export const SlackFailure = Schema.Union(SlackNotDone, SlackUnconfirmed);
export type SlackFailure = typeof SlackFailure.Type;
