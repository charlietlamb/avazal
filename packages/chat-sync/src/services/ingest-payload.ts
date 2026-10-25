import type { ScopeKeys } from "@avazal/crypto/scope-keys";
import { sealedText } from "@avazal/crypto/sealed-column";
import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";

const payloadAad = (workspaceId: ChatWorkspaceId) =>
  `chat_jobs:payload:${workspaceId}`;

export const sealIngestPayload = (
  keys: ScopeKeys,
  workspaceId: ChatWorkspaceId,
  rawBody: string
) =>
  Buffer.from(sealedText.seal(keys, payloadAad(workspaceId), rawBody)).toString(
    "base64"
  );

export const openIngestPayload = (
  keys: ScopeKeys,
  workspaceId: ChatWorkspaceId,
  sealedPayload: string
) =>
  sealedText.open(
    keys,
    payloadAad(workspaceId),
    new Uint8Array(Buffer.from(sealedPayload, "base64"))
  );
