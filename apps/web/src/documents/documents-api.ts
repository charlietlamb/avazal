import {
  type CreateDocument,
  Document,
  type DocumentId,
  DocumentRevision,
  DocumentRevisionContent,
  type DocumentRevisionId,
  FileNode,
  type MoveDocument,
  type RestoreDocument,
  type SaveDocument,
  type SaveDocumentDraft,
} from "@avazal/schema/documents";
import { Schema } from "effect";
import { jsonBody, request, requestJson } from "@/lib/api";

const ROOT = "/v1/documents";
const path = (id: DocumentId) => `${ROOT}/${encodeURIComponent(id)}`;
const Nodes = Schema.Struct({ nodes: Schema.Array(FileNode) });
const History = Schema.Struct({ revisions: Schema.Array(DocumentRevision) });

export const fetchDocuments = async (signal?: AbortSignal) =>
  (await requestJson(Nodes, ROOT, { signal })).nodes;
export const fetchDocument = (id: DocumentId, signal?: AbortSignal) =>
  requestJson(Document, path(id), { signal });
export const createDocument = (input: CreateDocument) =>
  requestJson(FileNode, ROOT, jsonBody("POST", input));
export const saveDocument = ({ id, ...input }: SaveDocument) =>
  requestJson(Document, `${path(id)}/content`, jsonBody("PUT", input));
export const saveDocumentDraft = ({ id, ...input }: SaveDocumentDraft) =>
  requestJson(Document, `${path(id)}/draft`, jsonBody("PUT", input));
export const moveDocument = ({ id, ...input }: MoveDocument) =>
  requestJson(FileNode, path(id), jsonBody("PATCH", input));
export const archiveDocument = async (
  id: DocumentId,
  expectedVersion: number
) => {
  await request(path(id), jsonBody("DELETE", { expectedVersion }));
};
export const fetchDocumentHistory = async (
  id: DocumentId,
  signal?: AbortSignal
) => (await requestJson(History, `${path(id)}/history`, { signal })).revisions;
export const fetchDocumentRevision = (
  id: DocumentId,
  revisionId: DocumentRevisionId,
  signal?: AbortSignal
) =>
  requestJson(
    DocumentRevisionContent,
    `${path(id)}/revisions/${encodeURIComponent(revisionId)}`,
    { signal }
  );
export const restoreDocument = ({ id, ...input }: RestoreDocument) =>
  requestJson(Document, `${path(id)}/restore`, jsonBody("POST", input));
