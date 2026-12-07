import { Schema } from "effect";

const SlackAuthorizeUrl = Schema.String.pipe(
  Schema.filter((value) => {
    const url = URL.parse(value);
    return (
      url?.origin === "https://slack.com" &&
      url.pathname === "/oauth/v2/authorize"
    );
  })
);

export const SlackStart = Schema.Struct({ url: SlackAuthorizeUrl });

const SlackChannel = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  memberCount: Schema.optional(Schema.Number),
  shared: Schema.optional(Schema.Boolean),
  state: Schema.optional(Schema.String),
});

export type SlackChannel = typeof SlackChannel.Type;

export const SlackChannelPage = Schema.Struct({
  items: Schema.Array(SlackChannel),
  nextCursor: Schema.optional(Schema.String),
});

export const isRecording = ({ state }: SlackChannel) =>
  state === "recording" || state === "paused";
