import { Schema } from "effect";

export const NoticeKind = Schema.Literal(
  "dm",
  "mention",
  "reply",
  "keyword",
  "todoAssigned",
  "todoStatus",
  "todoComment",
  "todoOther",
  "reminder",
  "agent",
  "mail"
);
export type NoticeKind = typeof NoticeKind.Type;

export const SLACK_NOTICE_KINDS = [
  "dm",
  "mention",
  "reply",
  "keyword",
] as const satisfies readonly NoticeKind[];

export const isSlackNoticeKind = (kind: NoticeKind) =>
  (SLACK_NOTICE_KINDS as readonly NoticeKind[]).includes(kind);

export const NoticeChannels = Schema.Struct({
  desktop: Schema.Boolean,
  inApp: Schema.Boolean,
  slackOpen: Schema.Boolean,
});
export type NoticeChannels = typeof NoticeChannels.Type;

export type NoticeChannel = keyof NoticeChannels;

const channels = (desktop: boolean, inApp: boolean): NoticeChannels => ({
  desktop,
  inApp,
  slackOpen: false,
});

export const DEFAULT_NOTICE_SETTINGS: Readonly<
  Record<NoticeKind, NoticeChannels>
> = {
  dm: channels(true, true),
  mention: channels(true, true),
  reply: channels(true, true),
  keyword: channels(true, false),
  todoAssigned: channels(true, true),
  todoStatus: channels(true, false),
  todoComment: channels(true, true),
  todoOther: channels(false, false),
  reminder: channels(true, true),
  agent: channels(true, true),
  mail: channels(true, false),
};

const setting = (kind: NoticeKind) =>
  Schema.optionalWith(NoticeChannels, {
    default: () => DEFAULT_NOTICE_SETTINGS[kind],
  });

export const NoticeSettings = Schema.Struct({
  dm: setting("dm"),
  mention: setting("mention"),
  reply: setting("reply"),
  keyword: setting("keyword"),
  todoAssigned: setting("todoAssigned"),
  todoStatus: setting("todoStatus"),
  todoComment: setting("todoComment"),
  todoOther: setting("todoOther"),
  reminder: setting("reminder"),
  agent: setting("agent"),
  mail: setting("mail"),
});
export type NoticeSettings = typeof NoticeSettings.Type;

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
