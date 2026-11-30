import { HttpApiEndpoint, HttpApiError, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { Seq, WorkspaceQuery } from "../../chat/api/chat";
import { ChatEventPage } from "../../chat/api/events";
import { Authentication } from "../authentication";

export class ChatEventsApi extends HttpApiGroup.make("chatEvents")
  .add(HttpApiEndpoint.get("stream", "/v1/chat/events"))
  .add(
    HttpApiEndpoint.get("list", "/v1/chat/events/list")
      .setUrlParams(Schema.Struct({ ...WorkspaceQuery.fields, after: Seq }))
      .addSuccess(ChatEventPage)
      .addError(HttpApiError.NotFound)
  )
  .middleware(Authentication) {}
