import { Presence } from "@avazal/schema/chat";
import {
  ChatLink,
  type HeartbeatRequest,
  HeartbeatResponse,
  type TypingRequest,
} from "@avazal/schema/chat-api";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import { Schema } from "effect";
import { jsonBody, request } from "@/mail/mail-api";

const decodeHeartbeat = Schema.decodeUnknownSync(HeartbeatResponse);
const decodeLink = Schema.decodeUnknownSync(ChatLink);

export const parsePresenceEvent = Schema.decodeUnknownOption(
  Schema.parseJson(
    Schema.Struct({
      workspaceId: ChatWorkspaceId,
      presences: Schema.Array(Presence),
    })
  )
);

export const parseTypingEvent = Schema.decodeUnknownOption(
  Schema.parseJson(
    Schema.Struct({
      workspaceId: ChatWorkspaceId,
      conversationId: ConversationId,
      threadRootId: Schema.NullOr(ExternalId),
      memberId: ExternalId,
    })
  )
);

export const sendHeartbeat = async (body: HeartbeatRequest) =>
  decodeHeartbeat(
    await (
      await request("/v1/realtime/heartbeat", jsonBody("POST", body))
    ).json()
  );

export const sendTyping = async (body: TypingRequest) => {
  await request("/v1/realtime/typing", jsonBody("POST", body));
};

export const fetchConversationLink = async (conversationId: ConversationId) =>
  decodeLink(
    await (
      await request(`/v1/chat/conversations/${conversationId}/link`)
    ).json()
  ).url;

export const fetchWorkspaceLink = async (workspaceId: ChatWorkspaceId) =>
  decodeLink(
    await (await request(`/v1/chat/workspaces/${workspaceId}/link`)).json()
  ).url;
