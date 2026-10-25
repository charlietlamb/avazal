import type { ActivityKind } from "@avazal/schema/chat-api";
import type { ConversationId, ExternalId } from "@avazal/schema/chat-ids";
import type { ChatMessage } from "@avazal/schema/chat-message";
import { plainText } from "@avazal/schema/chat-rich-text";
import type { ChatPreferences } from "@avazal/schema/chat-saved";

export type NoticeReason = "dm" | "mention" | "reply" | "keyword" | "message";

export interface NoticeCandidate {
  readonly kind: ActivityKind | "message";
  readonly message: ChatMessage;
}

export interface FocusedPlace {
  readonly conversationId: ConversationId;
  readonly threadRootId: ExternalId | null;
}

export interface NotifyContext {
  readonly focused: FocusedPlace | null;
  readonly me: ExternalId | null;
  readonly muted: ReadonlySet<ConversationId>;
  readonly prefs: Pick<
    ChatPreferences,
    "desktopNotifications" | "keywords" | "notifyAbout" | "threadReplies"
  >;
  readonly seen: ReadonlySet<string>;
  readonly since: Date;
}

export interface NoticeDecision {
  readonly message: ChatMessage;
  readonly reason: NoticeReason;
  readonly threadRootId: ExternalId | null;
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

export const parseKeywords = (value: string) =>
  value
    .split(",")
    .map((keyword) => keyword.trim())
    .filter((keyword) => keyword !== "");

const threadRootOf = (message: ChatMessage) =>
  message.thread !== null && message.thread.rootId !== message.id
    ? message.thread.rootId
    : null;

const authoredBy = (message: ChatMessage, me: ExternalId | null) =>
  me !== null &&
  message.author._tag === "Member" &&
  message.author.memberId === me;

const isFocused = (message: ChatMessage, focused: FocusedPlace | null) =>
  focused !== null &&
  focused.conversationId === message.conversationId &&
  (focused.threadRootId === null ||
    focused.threadRootId === threadRootOf(message));

const reasonOf = (
  candidate: NoticeCandidate,
  context: NotifyContext
): NoticeReason | null => {
  const { prefs } = context;
  const keyword = keywordHit(
    plainText(candidate.message.content),
    prefs.keywords
  );
  switch (candidate.kind) {
    case "dm":
    case "mention":
      return candidate.kind;
    case "reply":
      if (prefs.threadReplies) {
        return "reply";
      }
      return keyword ? "keyword" : null;
    case "reaction":
      return null;
    default:
      if (keyword) {
        return "keyword";
      }
      return prefs.notifyAbout === "all" &&
        !context.muted.has(candidate.message.conversationId)
        ? "message"
        : null;
  }
};

export const noticesFor = (
  candidates: readonly NoticeCandidate[],
  context: NotifyContext
): readonly NoticeDecision[] => {
  if (
    !context.prefs.desktopNotifications ||
    context.prefs.notifyAbout === "nothing"
  ) {
    return [];
  }
  const decided = new Map<string, NoticeDecision>();
  for (const candidate of candidates) {
    const { message } = candidate;
    if (
      decided.has(message.id) ||
      context.seen.has(message.id) ||
      message.sentAt <= context.since ||
      message.deletedAt !== null ||
      authoredBy(message, context.me) ||
      isFocused(message, context.focused)
    ) {
      continue;
    }
    const reason = reasonOf(candidate, context);
    if (reason !== null) {
      decided.set(message.id, {
        message,
        reason,
        threadRootId: threadRootOf(message),
      });
    }
  }
  return [...decided.values()];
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
  readonly reason: NoticeReason;
  readonly showPreview: boolean;
}) => {
  const titles: Readonly<Record<NoticeReason, string>> = {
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
