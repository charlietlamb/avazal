import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import { ConversationId, ExternalId } from "./chat-ids";
import { DocumentOperation, PublishDocument } from "./document-sync";
import {
  ArchiveDocument,
  CreateDocument,
  Document,
  DocumentConflict,
  DocumentId,
  DocumentInvalid,
  DocumentNotFound,
  DocumentOperationId,
  DocumentRevision,
  DocumentRevisionContent,
  DocumentRevisionId,
  DocumentStorageFailed,
  FileNode,
  MoveDocument,
  RestoreDocument,
  SaveDocument,
  SaveDocumentDraft,
} from "./documents";
import { Authentication } from "./principal";

const path = Schema.Struct({ id: DocumentId });

export const DocumentNodes = Schema.Struct({ nodes: Schema.Array(FileNode) });
export const DocumentHistory = Schema.Struct({
  revisions: Schema.Array(DocumentRevision),
});

export class DocumentsApi extends HttpApiGroup.make("documents")
  .add(HttpApiEndpoint.get("list", "/v1/documents").addSuccess(DocumentNodes))
  .add(
    HttpApiEndpoint.get("read", "/v1/documents/:id")
      .setPath(path)
      .addSuccess(Document)
  )
  .add(
    HttpApiEndpoint.post("create", "/v1/documents")
      .setPayload(CreateDocument)
      .addSuccess(FileNode, { status: 201 })
  )
  .add(
    HttpApiEndpoint.put("save", "/v1/documents/:id/content")
      .setPath(path)
      .setPayload(SaveDocument.omit("id"))
      .addSuccess(Document)
  )
  .add(
    HttpApiEndpoint.put("saveDraft", "/v1/documents/:id/draft")
      .setPath(path)
      .setPayload(SaveDocumentDraft.omit("id"))
      .addSuccess(Document)
  )
  .add(
    HttpApiEndpoint.patch("move", "/v1/documents/:id")
      .setPath(path)
      .setPayload(MoveDocument.omit("id"))
      .addSuccess(FileNode)
  )
  .add(
    HttpApiEndpoint.del("archive", "/v1/documents/:id")
      .setPath(path)
      .setPayload(ArchiveDocument.omit("id"))
      .addSuccess(HttpApiSchema.NoContent)
  )
  .add(
    HttpApiEndpoint.get("history", "/v1/documents/:id/history")
      .setPath(path)
      .addSuccess(DocumentHistory)
  )
  .add(
    HttpApiEndpoint.post("connectSlack", "/v1/documents/slack/connect")
      .setPayload(
        Schema.Struct({ conversationId: ConversationId, fileId: ExternalId })
      )
      .addSuccess(Document)
  )
  .add(
    HttpApiEndpoint.post("refresh", "/v1/documents/:id/refresh")
      .setPath(path)
      .addSuccess(Document)
  )
  .add(
    HttpApiEndpoint.post("publish", "/v1/documents/:id/publish")
      .setPath(path)
      .setPayload(PublishDocument.omit("id"))
      .addSuccess(DocumentOperation)
  )
  .add(
    HttpApiEndpoint.get(
      "operation",
      "/v1/documents/:id/operations/:operationId"
    )
      .setPath(
        Schema.Struct({ id: DocumentId, operationId: DocumentOperationId })
      )
      .addSuccess(DocumentOperation)
  )
  .add(
    HttpApiEndpoint.post("resolveDraft", "/v1/documents/:id/draft/resolve")
      .setPath(path)
      .setPayload(SaveDocumentDraft.omit("id"))
      .addSuccess(Document)
  )
  .add(
    HttpApiEndpoint.get("revision", "/v1/documents/:id/revisions/:revisionId")
      .setPath(
        Schema.Struct({ id: DocumentId, revisionId: DocumentRevisionId })
      )
      .addSuccess(DocumentRevisionContent)
  )
  .add(
    HttpApiEndpoint.post("restore", "/v1/documents/:id/restore")
      .setPath(path)
      .setPayload(RestoreDocument.omit("id"))
      .addSuccess(Document)
  )
  .addError(DocumentNotFound)
  .addError(DocumentConflict)
  .addError(DocumentInvalid)
  .addError(DocumentStorageFailed)
  .middleware(Authentication) {}
