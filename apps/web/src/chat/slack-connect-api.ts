import {
  type ConnectCommand,
  ConnectInvites,
  ConnectResult,
} from "@avazal/schema/chat-connect";
import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import { Schema } from "effect";
import { json } from "@/chat/chat-http";
import { linkAcrossOrigins } from "@/lib/auth-client";
import { operationRequest } from "./operation-request";

const path = (id: ChatWorkspaceId) =>
  `/v1/chat/workspaces/${id}/connect-invites`;
const fetchConnectInvites = async (id: ChatWorkspaceId, cursor?: string) =>
  Schema.decodeUnknownSync(ConnectInvites)(
    await json(
      `${path(id)}${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`
    )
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
