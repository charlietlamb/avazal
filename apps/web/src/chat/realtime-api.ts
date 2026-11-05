import {
  type HeartbeatRequest,
  HeartbeatResponse,
  type TypingRequest,
} from "@avazal/schema/chat-api";
import { Schema } from "effect";
import { json } from "@/chat/chat-http";
import { jsonBody, request } from "@/lib/api";

const decodeHeartbeat = Schema.decodeUnknownSync(HeartbeatResponse);

export const sendHeartbeat = async (body: HeartbeatRequest) =>
  decodeHeartbeat(await json("/v1/realtime/heartbeat", jsonBody("POST", body)));

export const sendTyping = async (body: TypingRequest) => {
  await request("/v1/realtime/typing", jsonBody("POST", body));
};
