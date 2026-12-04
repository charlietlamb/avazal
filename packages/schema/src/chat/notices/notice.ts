import { Option, Schema } from "effect";
import { WORKSPACE_PATHS } from "../../public/workspace-path";
import { ConversationId, ExternalId, SlackThreadRootId } from "../ids";

export const NoticeReason = Schema.Literal(
  "dm",
  "mention",
  "reply",
  "keyword",
  "urgent",
  "message",
  "reminder",
  "mail",
  "agent",
  "todo"
);
export type NoticeReason = typeof NoticeReason.Type;

export const NoticePlace = Schema.Struct({
  conversationId: ConversationId,
  threadRootId: Schema.NullOr(SlackThreadRootId),
});
export type NoticePlace = typeof NoticePlace.Type;

export const NoticeDelivery = Schema.Literal("native", "inApp");
export type NoticeDelivery = typeof NoticeDelivery.Type;

export const Notice = Schema.Struct({
  id: Schema.String,
  reason: NoticeReason,
  title: Schema.String,
  body: Schema.String,
  path: Schema.String,
  place: Schema.NullOr(NoticePlace),
  delivery: NoticeDelivery,
  inApp: Schema.optional(Schema.Boolean),
  offered: Schema.optional(Schema.Literal(true)),
  at: Schema.Date,
});
export type Notice = typeof Notice.Type;

export const NoticeRetracted = Schema.TaggedStruct("NoticeRetracted", {
  id: Schema.String,
});
export type NoticeRetracted = typeof NoticeRetracted.Type;

export const NoticeFrame = Schema.Union(Notice, NoticeRetracted);
export type NoticeFrame = typeof NoticeFrame.Type;

export const isRetraction = (frame: NoticeFrame): frame is NoticeRetracted =>
  "_tag" in frame;

export const NOTICE_EVENT = "notice";

export const encodeNoticeFrame = (frame: NoticeFrame) =>
  JSON.stringify(Schema.encodeSync(NoticeFrame)(frame));

export const decodeNoticeFrame = Schema.decodeUnknownOption(
  Schema.parseJson(NoticeFrame)
);

const decodeConversation = Schema.decodeUnknownOption(ConversationId);
const decodeExternal = Schema.decodeUnknownOption(ExternalId);

export const noticePlaceIn = (href: string): NoticePlace | null => {
  const search = new URL(href, "app://avazal").searchParams;
  return Option.match(decodeConversation(search.get("conversation")), {
    onNone: () => null,
    onSome: (conversationId) => ({
      conversationId,
      threadRootId: Option.getOrNull(decodeExternal(search.get("thread"))),
    }),
  });
};

export const isNoticeFor = (notice: Notice, place: NoticePlace | null) =>
  place !== null &&
  notice.place !== null &&
  place.conversationId === notice.place.conversationId &&
  (place.threadRootId === null ||
    place.threadRootId === notice.place.threadRootId);

export const noticePath = (
  place: NoticePlace & {
    readonly messageId?: string;
    readonly workspaceId: string;
  }
) => {
  const search = new URLSearchParams({
    workspace: place.workspaceId,
    conversation: place.conversationId,
  });
  if (place.threadRootId !== null) {
    search.set("thread", place.threadRootId);
  }
  if (place.messageId !== undefined) {
    search.set("message", place.messageId);
  }
  return `${WORKSPACE_PATHS.chat}?${search}`;
};

export type NoticeAction = "skip" | "native" | "inApp";

const DIRECT: ReadonlySet<NoticeReason> = new Set(["dm", "mention"]);

export const noticeAction = (
  notice: Notice,
  surface: {
    readonly attended: boolean;
    readonly href: string;
    readonly nativeAllowed: boolean;
    readonly shown: (id: string) => boolean;
  }
): NoticeAction => {
  if (
    surface.shown(notice.id) ||
    (surface.attended && isNoticeFor(notice, noticePlaceIn(surface.href)))
  ) {
    return "skip";
  }
  if (notice.delivery === "native" && surface.nativeAllowed) {
    return "native";
  }
  const inApp =
    (notice.delivery === "native" && DIRECT.has(notice.reason)) ||
    (notice.inApp ??
      (notice.reason === "reminder" || notice.reason === "agent"));
  return inApp ? "inApp" : "skip";
};

const SHOWN_LIMIT = 200;

export const rememberShown = (shown: readonly string[], id: string) =>
  [...shown.filter((known) => known !== id), id].slice(-SHOWN_LIMIT);
