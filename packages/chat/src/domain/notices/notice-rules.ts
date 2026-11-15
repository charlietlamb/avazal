import type { ChatPreferences } from "@avazal/schema/chat/messages/saved";
import type { NoticeReason } from "@avazal/schema/chat/notices/notice";

type MessageReason = Exclude<NoticeReason, "reminder" | "mail" | "agent">;

export interface NoticeFacts {
  readonly authorId: string | null;
  readonly deleted: boolean;
  readonly direct: boolean;
  readonly followedReply: boolean;
  readonly mentioned: boolean;
  readonly muted: boolean;
  readonly text: string;
}

export interface NoticeRules {
  readonly dndUntil: Date | null;
  readonly me: string;
  readonly now: Date;
  readonly prefs: Pick<
    ChatPreferences,
    "desktopNotifications" | "keywords" | "notifyAbout" | "threadReplies"
  >;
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

const paused = (rules: NoticeRules) =>
  !rules.prefs.desktopNotifications ||
  rules.prefs.notifyAbout === "nothing" ||
  (rules.dndUntil !== null && rules.dndUntil > rules.now);

export const noticeReason = (
  facts: NoticeFacts,
  rules: NoticeRules
): MessageReason | null => {
  if (paused(rules) || facts.deleted || facts.authorId === rules.me) {
    return null;
  }
  if (facts.direct) {
    return "dm";
  }
  if (facts.mentioned) {
    return "mention";
  }
  const keyword = keywordHit(facts.text, rules.prefs.keywords);
  if (facts.followedReply && rules.prefs.threadReplies) {
    return "reply";
  }
  if (keyword) {
    return "keyword";
  }
  return rules.prefs.notifyAbout === "all" && !facts.muted ? "message" : null;
};

const PREVIEW_LIMIT = 140;

export const noticeText = ({
  author,
  place,
  preview,
  reason,
  showPreview,
}: {
  readonly author: string;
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
  const trimmed = preview.trim();
  return {
    title: titles[reason],
    body:
      showPreview && trimmed !== ""
        ? trimmed.slice(0, PREVIEW_LIMIT)
        : "New message",
  };
};
