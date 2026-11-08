import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import {
  Document,
  type DocumentId,
  type DocumentOperationId,
  type SaveDocumentDraft,
} from "@avazal/schema/documents/documents";
import {
  DocumentOperation,
  type PublishDocument,
} from "@avazal/schema/documents/sync";
import { jsonBody, requestJson } from "@/lib/network/api";

const path = (id: DocumentId) => `/v1/documents/${encodeURIComponent(id)}`;

export const connectSlackCanvas = (
  conversationId: ConversationId,
  fileId: ExternalId,
  signal?: AbortSignal
) =>
  requestJson(Document, "/v1/documents/slack/connect", {
    ...jsonBody("POST", { conversationId, fileId }),
    signal,
  });
export const refreshDocument = (id: DocumentId, signal?: AbortSignal) =>
  requestJson(Document, `${path(id)}/refresh`, { method: "POST", signal });
export const publishDocument = ({ id, ...input }: PublishDocument) =>
  requestJson(
    DocumentOperation,
    `${path(id)}/publish`,
    jsonBody("POST", input)
  );
export const fetchDocumentOperation = (
  id: DocumentId,
  operationId: DocumentOperationId,
  signal?: AbortSignal
) =>
  requestJson(
    DocumentOperation,
    `${path(id)}/operations/${encodeURIComponent(operationId)}`,
    { signal }
  );
export const resolveDocumentDraft = ({ id, ...input }: SaveDocumentDraft) =>
  requestJson(Document, `${path(id)}/draft/resolve`, jsonBody("POST", input));
