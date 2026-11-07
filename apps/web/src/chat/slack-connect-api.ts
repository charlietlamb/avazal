import {
  type ConnectCommand,
  ConnectInvites,
  ConnectResult,
} from "@avazal/schema/chat/connections/connect";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { Schema } from "effect";
import { workspacePath } from "@/chat/chat-http";
import { requestJson } from "@/lib/api";
import { linkAcrossOrigins } from "@/lib/auth-linking";
import { operationRequest } from "./operation-request";

const path = (id: ChatWorkspaceId) => `${workspacePath(id)}/connect-invites`;
const fetchConnectInvites = async (id: ChatWorkspaceId, cursor?: string) =>
  requestJson(
    ConnectInvites,
    `${path(id)}${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`
  );
const writeConnectInvite = (id: ChatWorkspaceId, command: ConnectCommand) =>
  operationRequest(
    path(id),
    "POST",
    command,
    Schema.decodeUnknownSync(ConnectResult)
  );

export const liveConnectBackend = {
  read: fetchConnectInvites,
  write: writeConnectInvite,
  install: async () => {
    await linkAcrossOrigins("slack-connect", {
      callbackPath: "/chat",
      errorPath: "/chat",
    });
  },
};
export type ConnectBackend = typeof liveConnectBackend;
