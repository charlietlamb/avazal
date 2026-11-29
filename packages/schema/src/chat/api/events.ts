import { HttpApiEndpoint, HttpApiError, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { Authentication } from "../../authentication";
import { StoredChatEvent } from "../chat";
import { Seq, WorkspaceQuery } from "./chat";

export const CHAT_EVENT_PAGE = 500;

export const ChatEventPage = Schema.Struct({
  events: Schema.Array(StoredChatEvent),
  through: Schema.Number,
});
export type ChatEventPage = typeof ChatEventPage.Type;

export class ChatEventsApi extends HttpApiGroup.make("chatEvents")
  .add(HttpApiEndpoint.get("stream", "/v1/chat/events"))
  .add(
    HttpApiEndpoint.get("list", "/v1/chat/events/list")
      .setUrlParams(Schema.Struct({ ...WorkspaceQuery.fields, after: Seq }))
      .addSuccess(ChatEventPage)
      .addError(HttpApiError.NotFound)
  )
  .middleware(Authentication) {}
