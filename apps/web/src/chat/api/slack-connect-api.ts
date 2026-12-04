import {
  type ConnectCommand,
  ConnectInvites,
  ConnectResult,
} from "@avazal/schema/chat/connections/connect";
import type { ConnectInvitation } from "@avazal/schema/chat/connections/connect-invitation";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { ReadConnectInvitations } from "@avazal/schema/desktop/slack/slack-connect-requests";
import { CHAT_CONNECT_RESULT_PATH } from "@avazal/schema/errors";
import { Schema } from "effect";
import { workspacePath } from "@/chat/api/chat-http";
import { linkAcrossOrigins } from "@/lib/auth/auth-linking";
import { askSlack, type DesktopCaller } from "@/lib/desktop/ask-slack";
import { desktop } from "@/lib/desktop/desktop";
import { requestJson } from "@/lib/network/api";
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
const readInvitations =
  (call: DesktopCaller) =>
  (id: ChatWorkspaceId): Promise<readonly ConnectInvitation[]> =>
    askSlack(call, new ReadConnectInvitations({ workspaceId: id }));

export interface ConnectBackend {
  readonly install: () => Promise<void>;
  readonly invitations:
    | ((id: ChatWorkspaceId) => Promise<readonly ConnectInvitation[]>)
    | null;
  readonly read: typeof fetchConnectInvites;
  readonly write: typeof writeConnectInvite;
}

export const liveConnectBackend: ConnectBackend = {
  read: fetchConnectInvites,
  write: writeConnectInvite,
  install: async () => {
    await linkAcrossOrigins("slack-connect", {
      callbackPath: CHAT_CONNECT_RESULT_PATH,
      errorPath: CHAT_CONNECT_RESULT_PATH,
    });
  },
  invitations: desktop?.call ? readInvitations(desktop.call) : null,
};
