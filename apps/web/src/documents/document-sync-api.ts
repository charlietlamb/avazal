import type { ConversationId, ExternalId } from "@avazal/schema/chat-ids";
import {
  DocumentOperation,
  type PublishDocument,
} from "@avazal/schema/document-sync";
import {
  Document,
  type DocumentId,
  type DocumentOperationId,
  type SaveDocumentDraft,
} from "@avazal/schema/documents";
import { Schema } from "effect";
import { jsonBody, request } from "@/mail/mail-api";

const decodeDocument = Schema.decodeUnknownSync(Document);
const decodeOperation = Schema.decodeUnknownSync(DocumentOperation);
const path = (id: DocumentId) => `/v1/documents/${encodeURIComponent(id)}`;
export const connectSlackCanvas = async (
  conversationId: ConversationId,
  fileId: ExternalId,
  signal?: AbortSignal
) =>
  decodeDocument(
    await (
      await request("/v1/documents/slack/connect", {
        ...jsonBody("POST", { conversationId, fileId }),
        signal,
      })
    ).json()
  );
export const refreshDocument = async (id: DocumentId, signal?: AbortSignal) =>
  decodeDocument(
    await (
      await request(`${path(id)}/refresh`, { method: "POST", signal })
    ).json()
  );
export const publishDocument = async ({ id, ...input }: PublishDocument) =>
  decodeOperation(
    await (await request(`${path(id)}/publish`, jsonBody("POST", input))).json()
  );
export const fetchDocumentOperation = async (
  id: DocumentId,
  operationId: DocumentOperationId,
  signal?: AbortSignal
) =>
  decodeOperation(
    await (
      await request(
        `${path(id)}/operations/${encodeURIComponent(operationId)}`,
        { signal }
      )
    ).json()
  );

export const resolveDocumentDraft = async ({
  id,
  ...input
}: SaveDocumentDraft) =>
  decodeDocument(
    await (
      await request(`${path(id)}/draft/resolve`, jsonBody("POST", input))
    ).json()
  );
