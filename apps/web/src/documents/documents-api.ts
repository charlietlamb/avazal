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
import { jsonBody, request } from "@/mail/mail-api";

const ROOT = "/v1/documents";
const path = (id: DocumentId) => `${ROOT}/${encodeURIComponent(id)}`;
const json = async (url: string, init?: RequestInit) =>
  (await request(url, init)).json();
const decodeDocument = Schema.decodeUnknownSync(Document);
const decodeNode = Schema.decodeUnknownSync(FileNode);
const decodeNodes = Schema.decodeUnknownSync(
  Schema.Struct({ nodes: Schema.Array(FileNode) })
);
const decodeHistory = Schema.decodeUnknownSync(
  Schema.Struct({ revisions: Schema.Array(DocumentRevision) })
);

export const fetchDocuments = async (signal?: AbortSignal) =>
  decodeNodes(await json(ROOT, { signal })).nodes;
export const fetchDocument = async (id: DocumentId, signal?: AbortSignal) =>
  decodeDocument(await json(path(id), { signal }));
export const createDocument = async (input: CreateDocument) =>
  decodeNode(await json(ROOT, jsonBody("POST", input)));
export const saveDocument = async ({ id, ...input }: SaveDocument) =>
  decodeDocument(await json(`${path(id)}/content`, jsonBody("PUT", input)));
export const saveDocumentDraft = async ({ id, ...input }: SaveDocumentDraft) =>
  decodeDocument(await json(`${path(id)}/draft`, jsonBody("PUT", input)));
export const moveDocument = async ({ id, ...input }: MoveDocument) =>
  decodeNode(await json(path(id), jsonBody("PATCH", input)));
export const archiveDocument = async (
  id: DocumentId,
  expectedVersion: number
) => {
  await request(path(id), jsonBody("DELETE", { expectedVersion }));
};
export const fetchDocumentHistory = async (
  id: DocumentId,
  signal?: AbortSignal
) => decodeHistory(await json(`${path(id)}/history`, { signal })).revisions;

export const fetchDocumentRevision = async (
  id: DocumentId,
  revisionId: DocumentRevisionId,
  signal?: AbortSignal
) =>
  Schema.decodeUnknownSync(DocumentRevisionContent)(
    await json(`${path(id)}/revisions/${encodeURIComponent(revisionId)}`, {
      signal,
    })
  );
export const restoreDocument = async ({ id, ...input }: RestoreDocument) =>
  decodeDocument(await json(`${path(id)}/restore`, jsonBody("POST", input)));
