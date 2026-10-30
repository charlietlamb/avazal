import { ChatConnectInvites } from "@avazal/chat-sync/chat-connect-invites";
import type { ConnectCommand } from "@avazal/schema/chat-connect";
import { ConnectResult } from "@avazal/schema/chat-connect";
import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import type { OperationHeaders } from "@avazal/schema/chat-operation-result";
import { CurrentMember } from "@avazal/schema/principal";
import { Effect } from "effect";
import { answeredIn } from "./answered";
import { journaled } from "./operation";

interface WorkspacePath {
  readonly path: { readonly workspaceId: ChatWorkspaceId };
}
const services = Effect.zip(ChatConnectInvites, CurrentMember);
const answered = answeredIn("ChatConnectInvitesApi");
export const chatConnectInvites = ({
  path,
  urlParams,
}: WorkspacePath & { readonly urlParams: { readonly cursor?: string } }) =>
  answered(
    "list",
    Effect.flatMap(services, ([chat, session]) =>
      chat.list(session, path.workspaceId, urlParams.cursor)
    )
  );
export const chatConnectWrite = ({
  path,
  payload,
  headers,
}: WorkspacePath & {
  readonly payload: ConnectCommand;
  readonly headers?: OperationHeaders;
}) =>
  answered(
    "write",
    Effect.flatMap(services, ([chat, session]) =>
      journaled(
        session,
        path,
        headers,
        "connect",
        payload,
        ConnectResult,
        chat.write(session, path.workspaceId, payload)
      )
    )
  );
