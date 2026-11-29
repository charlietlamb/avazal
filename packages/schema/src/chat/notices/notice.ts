import { HttpApiEndpoint, HttpApiGroup } from "@effect/platform";
import { Option, Schema } from "effect";
import { Authentication } from "../../principal";
import { ConversationId, ExternalId } from "../ids";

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
  threadRootId: Schema.NullOr(ExternalId),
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
  at: Schema.Date,
});
export type Notice = typeof Notice.Type;

export const NOTICE_EVENT = "notice";

export const encodeNoticeFrame = (notice: Notice) =>
  JSON.stringify(Schema.encodeSync(Notice)(notice));

export const decodeNoticeFrame = Schema.decodeUnknownOption(
  Schema.parseJson(Notice)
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
  place: NoticePlace & { readonly workspaceId: string }
) => {
  const search = new URLSearchParams({
    workspace: place.workspaceId,
    conversation: place.conversationId,
  });
  if (place.threadRootId !== null) {
    search.set("thread", place.threadRootId);
  }
  return `/chat?${search}`;
};

export class NoticesApi extends HttpApiGroup.make("notices")
  .add(HttpApiEndpoint.get("stream", "/v1/notices/events"))
  .middleware(Authentication) {}

export type NoticeAction = "skip" | "native" | "inApp";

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
    notice.inApp ?? (notice.reason === "reminder" || notice.reason === "agent");
  return inApp ? "inApp" : "skip";
};

const SHOWN_LIMIT = 200;

export const rememberShown = (shown: readonly string[], id: string) =>
  [...shown.filter((known) => known !== id), id].slice(-SHOWN_LIMIT);
