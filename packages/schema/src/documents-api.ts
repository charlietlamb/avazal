import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import {
  ArchiveDocument,
  CreateDocument,
  Document,
  DocumentConflict,
  DocumentId,
  DocumentInvalid,
  DocumentNotFound,
  DocumentRevision,
  DocumentStorageFailed,
  FileNode,
  MoveDocument,
  SaveDocument,
  SaveDocumentDraft,
} from "./documents";
import { Authentication } from "./principal";

const path = Schema.Struct({ id: DocumentId });
export class DocumentsApi extends HttpApiGroup.make("documents")
  .add(
    HttpApiEndpoint.get("list", "/v1/documents").addSuccess(
      Schema.Struct({ nodes: Schema.Array(FileNode) })
    )
  )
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
      .addSuccess(Schema.Struct({ revisions: Schema.Array(DocumentRevision) }))
  )
  .addError(DocumentNotFound)
  .addError(DocumentConflict)
  .addError(DocumentInvalid)
  .addError(DocumentStorageFailed)
  .middleware(Authentication) {}
