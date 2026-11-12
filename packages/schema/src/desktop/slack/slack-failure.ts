import { Schema } from "effect";

export class SlackNotDone extends Schema.TaggedError<SlackNotDone>()(
  "SlackNotDone",
  { reason: Schema.String }
) {}

/* Slack may have applied the change; the caller must not assume either way. */
export class SlackUnconfirmed extends Schema.TaggedError<SlackUnconfirmed>()(
  "SlackUnconfirmed",
  { reason: Schema.String }
) {}

export const SlackFailure = Schema.Union(SlackNotDone, SlackUnconfirmed);
export type SlackFailure = typeof SlackFailure.Type;
