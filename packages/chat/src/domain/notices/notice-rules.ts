import type { SystemEvent } from "@avazal/schema/chat/messages/message";
import type {
  ChatPreferences,
  NotifyAbout,
} from "@avazal/schema/chat/messages/saved";
import type { NoticeReason } from "@avazal/schema/chat/notices/notice";
import {
  hasNoticeChannel,
  type NoticeKind,
  type NoticeRoute,
  noticeRoute,
} from "@avazal/schema/chat/notices/notice-settings";
import type {
  SlackChannelNotify,
  SlackNotificationSettings,
} from "@avazal/schema/chat/sidebar/slack-sidebar";
import { Option } from "effect";

export type MessageReason = Exclude<
  NoticeReason,
  "reminder" | "mail" | "agent" | "todo" | "urgent"
>;

export interface NoticeFacts {
  readonly authorId: string | null;
  readonly comment: "root" | "reply" | null;
  readonly conversationId: string;
  readonly deleted: boolean;
  readonly direct: boolean;
  readonly edited: boolean;
  readonly groupDm?: boolean;
  readonly mention: "direct" | "broadcast" | "here" | null;
  readonly muted: boolean;
  readonly reply: boolean;
  readonly text: string;
  readonly threadFollowing: boolean | null;
}

export interface NoticeRules {
  readonly channels: ReadonlyMap<string, SlackChannelNotify>;
  readonly desktopPush?: boolean;
  readonly dndUntil: Date | null;
  readonly groupDmNotifyAbout?: NotifyAbout;
  readonly me: string;
  readonly now: Date;
  readonly prefs: Pick<
    ChatPreferences,
    "desktopNotifications" | "keywords" | "notifyAbout" | "threadReplies"
  >;
  readonly slackActive?: boolean;
}

const WORD_EDGE = /[\p{L}\p{N}_]/u;

const escaped = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const keywordHit = (text: string, keywords: readonly string[]) =>
  keywords
    .map((keyword) => keyword.trim())
    .filter((keyword) => keyword !== "")
    .some((keyword) => {
      const before = WORD_EDGE.test(keyword.at(0) ?? "")
        ? "(?<![\\p{L}\\p{N}_])"
        : "";
      const after = WORD_EDGE.test(keyword.at(-1) ?? "")
        ? "(?![\\p{L}\\p{N}_])"
        : "";
      return new RegExp(`${before}${escaped(keyword)}${after}`, "iu").test(
        text
      );
    });

export const followSlack = (
  prefs: NoticeRules["prefs"],
  slack: Option.Option<SlackNotificationSettings>
): Pick<
  NoticeRules,
  "channels" | "desktopPush" | "groupDmNotifyAbout" | "prefs"
> =>
  Option.match(slack, {
    onNone: () => ({ prefs, channels: new Map() }),
    onSome: (settings) => ({
      prefs: {
        ...prefs,
        notifyAbout: settings.notifyAbout ?? prefs.notifyAbout,
        threadReplies: settings.threadReplies ?? prefs.threadReplies,
        keywords: settings.keywords ?? prefs.keywords,
      },
      desktopPush: settings.desktopPush,
      groupDmNotifyAbout: settings.groupDmNotifyAbout,
      channels: new Map(
        (settings.channels ?? []).map((channel) => [
          channel.conversationId,
          channel,
        ])
      ),
    }),
  });

const groupDmLevel = (facts: NoticeFacts, rules: NoticeRules) =>
  facts.groupDm ? rules.groupDmNotifyAbout : undefined;

const levelOf = (facts: NoticeFacts, rules: NoticeRules) =>
  rules.channels.get(facts.conversationId)?.notifyAbout ??
  groupDmLevel(facts, rules) ??
  rules.prefs.notifyAbout;

const directNeedsMention = (facts: NoticeFacts, rules: NoticeRules) =>
  facts.groupDm &&
  (rules.channels.get(facts.conversationId)?.notifyAbout ??
    groupDmLevel(facts, rules)) === "mentions";

const MESSAGE_NOTICE_KIND: Readonly<Record<MessageReason, NoticeKind>> = {
  dm: "dm",
  mention: "mention",
  reply: "reply",
  keyword: "keyword",
  message: "mention",
};

export const routeFor = (
  kind: NoticeKind,
  prefs: Pick<ChatPreferences, "desktopNotifications" | "notices">,
  slackOpen: boolean
): NoticeRoute | null => {
  const channels = prefs.notices[kind];
  return slackOpen && hasNoticeChannel(kind, "slackOpen") && !channels.slackOpen
    ? null
    : noticeRoute(channels, prefs.desktopNotifications);
};

export const messageNoticeRoute = (
  reason: MessageReason,
  conversationId: string,
  rules: NoticeRules & {
    readonly notices: ChatPreferences["notices"];
    readonly slackOpen: boolean;
  }
): NoticeRoute | null =>
  routeFor(
    MESSAGE_NOTICE_KIND[reason],
    {
      notices: rules.notices,
      desktopNotifications:
        rules.prefs.desktopNotifications &&
        (rules.channels.get(conversationId)?.desktopPush ??
          rules.desktopPush) !== false,
    },
    rules.slackOpen
  );

const silent = (facts: NoticeFacts, rules: NoticeRules) =>
  (rules.dndUntil !== null && rules.dndUntil > rules.now) ||
  facts.muted ||
  facts.comment === "root" ||
  facts.deleted ||
  facts.edited ||
  facts.authorId === rules.me ||
  levelOf(facts, rules) === "nothing";

const replyReason = (
  facts: NoticeFacts,
  rules: NoticeRules
): MessageReason | null => {
  if (
    !(
      facts.threadFollowing ??
      ((facts.direct && !facts.groupDm) ||
        rules.channels.get(facts.conversationId)?.followAllThreads === true)
    )
  ) {
    return null;
  }
  if (rules.prefs.threadReplies) {
    return "reply";
  }
  return keywordHit(facts.text, rules.prefs.keywords) ? "keyword" : null;
};

export const noticeReason = (
  facts: NoticeFacts,
  rules: NoticeRules
): MessageReason | null => {
  if (silent(facts, rules)) {
    return null;
  }
  if (facts.direct && !facts.reply && !directNeedsMention(facts, rules)) {
    return "dm";
  }
  if (
    facts.mention === "direct" ||
    ((facts.mention === "broadcast" ||
      (facts.mention === "here" && rules.slackActive === true)) &&
      !facts.reply &&
      !rules.channels.get(facts.conversationId)?.suppressBroadcasts)
  ) {
    return "mention";
  }
  if (facts.reply && facts.comment === null) {
    return replyReason(facts, rules);
  }
  if (keywordHit(facts.text, rules.prefs.keywords)) {
    return "keyword";
  }
  return levelOf(facts, rules) === "all" ? "message" : null;
};

const PREVIEW_LIMIT = 140;

const joinedText = (who: string | undefined, inviter: string | undefined) =>
  inviter === undefined
    ? `${who ?? "A new member"} joined the channel`
    : `${inviter} added ${who ?? "a new member"} to the channel`;

export const systemActivity = (
  event: SystemEvent | null,
  nameOf: (memberId: string) => string | undefined
) => {
  switch (event?._tag) {
    case "joined":
      return joinedText(
        nameOf(event.memberId),
        event.inviterId === null || event.inviterId === event.memberId
          ? undefined
          : nameOf(event.inviterId)
      );
    case "left":
      return `${nameOf(event.memberId) ?? "A member"} left the channel`;
    default:
      return null;
  }
};

export const noticeText = ({
  activity,
  author,
  comment,
  place,
  preview,
  reason,
  showPreview,
}: {
  readonly activity: string | null;
  readonly author: string;
  readonly comment: boolean;
  readonly place: string;
  readonly preview: string;
  readonly reason: MessageReason;
  readonly showPreview: boolean;
}) => {
  const titles: Readonly<Record<MessageReason, string>> = {
    dm: author,
    mention: `${author} in ${place}`,
    reply: `${author} replied in ${place}`,
    keyword: `${author} in ${place}`,
    message: `${author} in ${place}`,
  };
  if (activity !== null) {
    return { title: place, body: activity };
  }
  const trimmed = preview.trim();
  const hidden = comment ? "New comment" : "New message";
  return {
    title: comment ? `${author} commented in ${place}` : titles[reason],
    body:
      showPreview && trimmed !== "" ? trimmed.slice(0, PREVIEW_LIMIT) : hidden,
  };
};
