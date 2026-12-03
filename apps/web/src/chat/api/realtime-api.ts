import {
  type HeartbeatRequest,
  HeartbeatResponse,
  type TypingRequest,
} from "@avazal/schema/chat/api/realtime";
import { jsonBody, request, requestJson } from "@/lib/network/api";

export const sendHeartbeat = async (
  body: HeartbeatRequest,
  signal: AbortSignal
) =>
  requestJson(HeartbeatResponse, "/v1/realtime/heartbeat", {
    ...jsonBody("POST", body),
    signal,
  });

export const sendTyping = async (body: TypingRequest) => {
  await request("/v1/realtime/typing", jsonBody("POST", body));
};
