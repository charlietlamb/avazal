import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import {
  HeartbeatRequest,
  HeartbeatResponse,
  ReadRequest,
  SlackAgentStatusSeen,
  SlackReadMarked,
  SlackTypingSeen,
  TypingRequest,
} from "../../chat/api/realtime";
import { Authentication } from "../authentication";

export class RealtimeApi extends HttpApiGroup.make("realtime")
  .add(
    HttpApiEndpoint.post("heartbeat", "/v1/realtime/heartbeat")
      .setPayload(HeartbeatRequest)
      .addSuccess(HeartbeatResponse)
  )
  .add(
    HttpApiEndpoint.post("typing", "/v1/realtime/typing")
      .setPayload(TypingRequest)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.post("slackTyping", "/v1/realtime/slack-typing")
      .setPayload(SlackTypingSeen)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.post("slackAgentStatus", "/v1/realtime/slack-agent-status")
      .setPayload(SlackAgentStatusSeen)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.post("slackReadMarked", "/v1/realtime/slack-read-marked")
      .setPayload(SlackReadMarked)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.post("read", "/v1/realtime/read")
      .setPayload(ReadRequest)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
  )
  .middleware(Authentication) {}
