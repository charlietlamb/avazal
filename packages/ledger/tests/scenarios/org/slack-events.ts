import { type Channel, channels } from "./cast";

export interface Posted {
  readonly channel: string;
  readonly subject: string;
  readonly text: string;
  readonly ts: string;
  readonly user: string;
}

const base = (channel: Channel, ts: string) => ({
  type: "message",
  channel: channels[channel].id,
  channel_type: "channel",
  ts,
  event_ts: ts,
});

export const subjectOf = (channel: Channel, ts: string) =>
  `slack:${channels[channel].id}:${ts}`;

export const tsOf = (subject: string) =>
  subject.slice(subject.lastIndexOf(":") + 1);

export const userPost = (
  channel: Channel,
  ts: string,
  user: string,
  text: string,
  thread?: string,
  app?: string
) => ({
  ...base(channel, ts),
  user,
  text,
  ...(thread === undefined ? {} : { thread_ts: thread }),
  ...(app === undefined ? {} : { bot_id: `B${app}`, app_id: `A${app}` }),
});

export const botPost = (
  channel: Channel,
  ts: string,
  bot: string,
  text: string,
  thread?: string
) => ({
  ...base(channel, ts),
  subtype: "bot_message",
  bot_id: bot,
  username: "Deploy bot",
  text,
  ...(thread === undefined ? {} : { thread_ts: thread }),
});

export const edited = (
  channel: Channel,
  posted: Posted,
  editTs: string,
  before: string,
  after: string
) => ({
  ...base(channel, editTs),
  subtype: "message_changed",
  message: {
    ts: posted.ts,
    user: posted.user,
    text: after,
    edited: { user: posted.user, ts: editTs },
  },
  previous_message: { ts: posted.ts, user: posted.user, text: before },
});

export const deleted = (channel: Channel, posted: Posted, eventTs: string) => ({
  ...base(channel, eventTs),
  subtype: "message_deleted",
  deleted_ts: posted.ts,
  previous_message: { ts: posted.ts, user: posted.user },
});
