import type { ConversationId } from "@avazal/schema/chat/ids";
import { DocumentId } from "@avazal/schema/documents/documents";
import type { WorkItemId } from "@avazal/schema/tasks/work";
import {
  DocumentWorkItem,
  WorkDocument,
} from "@avazal/schema/tasks/work-documents";
import { type QueryClient, queryOptions } from "@tanstack/react-query";
import { Option, Schema } from "effect";
import { connectSlackCanvas } from "@/documents/api/document-sync-api";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { jsonBody, request, requestJson } from "@/lib/network/api";
import { refOf, refQuery } from "@/objects/ref-queries";

const workPath = (id: WorkItemId) => `/v1/work/items/${id}/documents`;
const scope = (conversationId: ConversationId) =>
  new URLSearchParams({ conversationId }).toString();
const linkedDocuments = Schema.Array(WorkDocument);
const relatedTodos = Schema.Array(DocumentWorkItem);

export const workDocumentsQuery = (
  id: WorkItemId,
  conversationId: ConversationId
) =>
  queryOptions({
    queryKey: ["work-documents", id, conversationId] as const,
    queryFn: ({ signal }) =>
      requestJson(linkedDocuments, `${workPath(id)}?${scope(conversationId)}`, {
        signal,
      }),
    meta: INLINE_ERRORS,
  });

export const documentWorkItemsQuery = (id: DocumentId) =>
  queryOptions({
    queryKey: ["document-work-items", id] as const,
    queryFn: ({ signal }) =>
      requestJson(
        relatedTodos,
        `/v1/documents/${encodeURIComponent(id)}/work-items`,
        { signal }
      ),
    meta: INLINE_ERRORS,
  });

export const linkWorkDocument = (
  id: WorkItemId,
  conversationId: ConversationId,
  documentId: DocumentId
) =>
  requestJson(
    WorkDocument,
    workPath(id),
    jsonBody("POST", { conversationId, documentId })
  );

export const unlinkWorkDocument = (
  id: WorkItemId,
  conversationId: ConversationId,
  documentId: DocumentId
) =>
  request(
    `${workPath(id)}/${encodeURIComponent(documentId)}?${scope(conversationId)}`,
    { method: "DELETE" }
  );

const decodeId = Schema.decodeUnknownOption(DocumentId);

export const resolveDocumentLink = async (
  client: QueryClient,
  value: string
) => {
  const url = new URL(value, globalThis.location.origin);
  if (url.origin === globalThis.location.origin && url.pathname === "/files") {
    return Option.getOrThrow(decodeId(url.searchParams.get("document")));
  }
  const ref = refOf(url.href);
  const summary =
    ref === null ? null : await client.fetchQuery(refQuery(url.href, ref));
  if (summary?._tag === "Document") {
    return summary.id;
  }
  if (
    summary?._tag === "File" &&
    summary.kind === "canvas" &&
    summary.conversationId !== null
  ) {
    const document = await connectSlackCanvas(
      summary.conversationId,
      summary.fileId
    );
    return document.node.id;
  }
  throw new Error("This link does not resolve to a readable document.");
};
