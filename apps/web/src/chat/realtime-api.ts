import {
  ChatLink,
  type HeartbeatRequest,
  HeartbeatResponse,
  type TypingRequest,
} from "@avazal/schema/chat-api";
import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat-ids";
import { Schema } from "effect";
import { conversationPath, json, workspacePath } from "@/chat/chat-http";
import { jsonBody, request } from "@/mail/mail-api";

const decodeHeartbeat = Schema.decodeUnknownSync(HeartbeatResponse);
const decodeLink = Schema.decodeUnknownSync(ChatLink);

export const sendHeartbeat = async (body: HeartbeatRequest) =>
  decodeHeartbeat(await json("/v1/realtime/heartbeat", jsonBody("POST", body)));

export const sendTyping = async (body: TypingRequest) => {
  await request("/v1/realtime/typing", jsonBody("POST", body));
};

export const fetchConversationLink = async (conversationId: ConversationId) =>
  decodeLink(await json(`${conversationPath(conversationId)}/link`)).url;

export const fetchWorkspaceLink = async (workspaceId: ChatWorkspaceId) =>
  decodeLink(await json(`${workspacePath(workspaceId)}/link`)).url;
