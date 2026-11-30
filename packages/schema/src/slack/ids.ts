import { Schema } from "effect";

export const ViewId = Schema.NonEmptyTrimmedString.pipe(
  Schema.brand("ViewId")
).annotations({
  identifier: "ViewId",
  description: "A Slack view id, e.g. V0123ABCD.",
});
export type ViewId = typeof ViewId.Type;

export const SlackTriggerId = Schema.NonEmptyTrimmedString.pipe(
  Schema.brand("SlackTriggerId")
).annotations({
  identifier: "SlackTriggerId",
  description:
    "The short-lived Slack trigger_id that opens a modal. Not an ambient TriggerId.",
});
export type SlackTriggerId = typeof SlackTriggerId.Type;

export const EmojiName = Schema.String.pipe(
  Schema.pattern(/^[a-z0-9_+-]+(?:::skin-tone-[2-6])?$/),
  Schema.maxLength(100),
  Schema.brand("EmojiName")
).annotations({
  identifier: "EmojiName",
  description:
    "A Slack emoji short name without colons, e.g. eyes, +1 or thumbsup::skin-tone-2.",
});
export type EmojiName = typeof EmojiName.Type;
