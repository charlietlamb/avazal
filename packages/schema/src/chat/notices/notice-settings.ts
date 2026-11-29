import { Record as Rec, Schema } from "effect";

export const NoticeKind = Schema.Literal(
  "dm",
  "mention",
  "reply",
  "keyword",
  "urgent",
  "todoAssigned",
  "todoStatus",
  "todoComment",
  "todoOther",
  "reminder",
  "agent",
  "mail"
);
export type NoticeKind = typeof NoticeKind.Type;

export const NoticeChannels = Schema.Struct({
  desktop: Schema.Boolean,
  inApp: Schema.Boolean,
  slackOpen: Schema.Boolean,
  slackDm: Schema.Boolean,
});
export type NoticeChannels = typeof NoticeChannels.Type;

export type NoticeChannel = keyof NoticeChannels;

const SLACK_OPEN: readonly NoticeChannel[] = ["desktop", "inApp", "slackOpen"];
const SLACK_DM: readonly NoticeChannel[] = ["desktop", "inApp", "slackDm"];
const APP_ONLY: readonly NoticeChannel[] = ["desktop", "inApp"];

export const NOTICE_CHANNELS: Readonly<
  Record<NoticeKind, readonly NoticeChannel[]>
> = {
  dm: SLACK_OPEN,
  mention: SLACK_OPEN,
  reply: SLACK_OPEN,
  keyword: SLACK_OPEN,
  urgent: SLACK_DM,
  todoAssigned: APP_ONLY,
  todoStatus: APP_ONLY,
  todoComment: APP_ONLY,
  todoOther: APP_ONLY,
  reminder: APP_ONLY,
  agent: SLACK_DM,
  mail: APP_ONLY,
};

export const hasNoticeChannel = (kind: NoticeKind, channel: NoticeChannel) =>
  NOTICE_CHANNELS[kind].includes(channel);

export const kindsWithChannel = (channel: NoticeChannel) =>
  NoticeKind.literals.filter((kind) => hasNoticeChannel(kind, channel));

const channels = (
  desktop: boolean,
  inApp: boolean,
  slackDm = false
): NoticeChannels => ({
  desktop,
  inApp,
  slackOpen: false,
  slackDm,
});

export const DEFAULT_NOTICE_SETTINGS: Readonly<
  Record<NoticeKind, NoticeChannels>
> = {
  dm: channels(true, true),
  mention: channels(true, true),
  reply: channels(true, true),
  keyword: channels(true, false),
  urgent: channels(true, true),
  todoAssigned: channels(true, true),
  todoStatus: channels(true, false),
  todoComment: channels(true, true),
  todoOther: channels(false, false),
  reminder: channels(true, true),
  agent: channels(true, true, true),
  mail: channels(true, false),
};

const StoredChannels = Schema.Struct({
  desktop: Schema.Boolean,
  inApp: Schema.Boolean,
  slackOpen: Schema.Boolean,
  slackDm: Schema.optional(Schema.Boolean),
});

export const NoticeSettings = Schema.transform(
  Schema.partial(Schema.Record({ key: NoticeKind, value: StoredChannels })),
  Schema.typeSchema(Schema.Record({ key: NoticeKind, value: NoticeChannels })),
  {
    strict: true,
    decode: (stored) =>
      Rec.map(DEFAULT_NOTICE_SETTINGS, (defaults, kind) => ({
        ...defaults,
        ...stored[kind],
      })),
    encode: (settings) => settings,
  }
);
export type NoticeSettings = typeof NoticeSettings.Type;

export const slackDmOn = (settings: NoticeSettings, kind: NoticeKind) =>
  hasNoticeChannel(kind, "slackDm") && settings[kind].slackDm;

export const noticeSettingsWith = (
  settings: NoticeSettings,
  kind: NoticeKind,
  channel: NoticeChannel,
  on: boolean
): NoticeSettings => ({
  ...settings,
  [kind]: { ...settings[kind], [channel]: on },
});

export type NoticeRoute = Readonly<{
  delivery: "native" | "inApp";
  inApp: boolean;
}>;

export const noticeRoute = (
  channel: NoticeChannels,
  desktopOn: boolean
): NoticeRoute | null => {
  if (channel.desktop && desktopOn) {
    return { delivery: "native", inApp: channel.inApp };
  }
  return channel.inApp ? { delivery: "inApp", inApp: true } : null;
};
