import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { RealtimeApi } from "../api/chat/realtime";
import { ChatWriteApi } from "../api/chat/write";
import {
  ConversationId,
  SlackScheduledMessageId,
  SlackThreadRootId,
} from "../chat/ids";
import { AgentAuthentication } from "./agent-authentication";
import { ConversationRef } from "./chat";
import { MessageBody, MessageRef, Reaction, withBody } from "./messages";
import { endpointOf, rpcFrom } from "./rpc";

const IDS =
  "conversationId comes from conversations_list and messageId from messages_list.";

const ReadMark = Schema.Struct({
  ...MessageRef.fields,
  threadRootId: Schema.optional(SlackThreadRootId),
});

export class PublicMessageActionsApi extends HttpApiGroup.make("messageActions")
  .add(
    rpcFrom("messages", "unreact", endpointOf(ChatWriteApi, "unreact"), {
      scope: "chat:write",
      risk: "outward",
      summary: "Remove your reaction",
      description: `Removes your emoji reaction from a message. emoji is the Slack name without colons, as messages_react took it. ${IDS}`,
    }).setPayload(Reaction)
  )
  .add(
    rpcFrom("messages", "delete", endpointOf(ChatWriteApi, "remove"), {
      scope: "chat:write",
      risk: "outward",
      summary: "Delete a message you posted",
      description: `Deletes a message you posted for everyone. It cannot be undone. ${IDS}`,
    }).setPayload(MessageRef)
  )
  .add(
    rpcFrom("messages", "pin", endpointOf(ChatWriteApi, "pin"), {
      scope: "chat:write",
      risk: "outward",
      summary: "Pin a message",
      description: `Pins a message to its channel for everyone in it. List pins with pins_list. ${IDS}`,
    }).setPayload(MessageRef)
  )
  .add(
    rpcFrom("messages", "unpin", endpointOf(ChatWriteApi, "unpin"), {
      scope: "chat:write",
      risk: "outward",
      summary: "Unpin a message",
      description: `Removes a message from its channel's pins. ${IDS}`,
    }).setPayload(MessageRef)
  )
  .add(
    rpcFrom("messages", "forward", endpointOf(ChatWriteApi, "forward"), {
      scope: "chat:write",
      risk: "outward",
      summary: "Share a message to another channel or DM",
      description: `Posts a message into another channel or DM, with an optional note as text or content. toConversationId comes from conversations_list or conversations_open_dm. ${IDS}`,
    }).setPayload(
      Schema.Struct({
        ...MessageRef.fields,
        ...MessageBody.fields,
        toConversationId: ConversationId,
      })
    )
  )
  .add(
    rpcFrom("messages", "mark_read", endpointOf(RealtimeApi, "read"), {
      scope: "chat:write",
      risk: "inApp",
      summary: "Mark a channel or thread read",
      description: `Marks everything up to and including a message as read for you. Set threadRootId to the root message's id to mark a thread instead. ${IDS}`,
    }).setPayload(ReadMark)
  )
  .add(
    rpcFrom("messages", "mark_unread", endpointOf(RealtimeApi, "read"), {
      scope: "chat:write",
      risk: "inApp",
      summary: "Mark unread from a message",
      description: `Marks a message and everything after it as unread for you, as Slack's "Mark unread" does. Set threadRootId for a message in a thread. ${IDS}`,
    }).setPayload(ReadMark)
  )
  .add(
    rpcFrom("messages", "schedule", endpointOf(ChatWriteApi, "schedule"), {
      scope: "chat:write",
      risk: "outward",
      summary: "Schedule a message",
      description:
        "Schedules a message to post as you at sendAt, an ISO date-time. Set threadRootId to reply in a thread. List scheduled messages with messages_scheduled and cancel one with messages_unschedule. conversationId comes from conversations_list.",
    }).setPayload(
      withBody(
        Schema.Struct({
          ...ConversationRef.fields,
          ...MessageBody.fields,
          threadRootId: Schema.optional(SlackThreadRootId),
          broadcast: Schema.optional(Schema.Boolean),
          sendAt: Schema.Date,
        })
      )
    )
  )
  .add(
    rpcFrom("messages", "unschedule", endpointOf(ChatWriteApi, "unschedule"), {
      scope: "chat:write",
      risk: "outward",
      summary: "Cancel a scheduled message",
      description:
        "Cancels a message scheduled to post later. scheduledId and conversationId come from messages_scheduled.",
    }).setPayload(
      Schema.Struct({
        ...ConversationRef.fields,
        scheduledId: SlackScheduledMessageId,
      })
    )
  )
  .middleware(AgentAuthentication) {}
