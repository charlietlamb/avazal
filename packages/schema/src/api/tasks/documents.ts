import { HttpApiEndpoint, HttpApiError, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { ChatRejected } from "../../chat/api/chat";
import { DocumentId, DocumentNotFound } from "../../documents/documents";
import { WorkItemPath, WorkItemScope } from "../../tasks/work";
import { DocumentWorkItem, WorkDocument } from "../../tasks/work-documents";
import { Authentication } from "../authentication";

const documentPath = Schema.Struct({ documentId: DocumentId });

export class WorkDocumentsApi extends HttpApiGroup.make("workDocuments")
  .add(
    HttpApiEndpoint.get("list", "/v1/work/items/:id/documents")
      .setPath(WorkItemPath)
      .setUrlParams(WorkItemScope)
      .addSuccess(Schema.Array(WorkDocument))
  )
  .add(
    HttpApiEndpoint.post("link", "/v1/work/items/:id/documents")
      .setPath(WorkItemPath)
      .setPayload(
        Schema.Struct({ ...WorkItemScope.fields, ...documentPath.fields })
      )
      .addSuccess(WorkDocument)
  )
  .add(
    HttpApiEndpoint.del("unlink", "/v1/work/items/:id/documents/:documentId")
      .setPath(
        Schema.Struct({ ...WorkItemPath.fields, ...documentPath.fields })
      )
      .setUrlParams(WorkItemScope)
  )
  .add(
    HttpApiEndpoint.get("backlinks", "/v1/documents/:documentId/work-items")
      .setPath(documentPath)
      .addSuccess(Schema.Array(DocumentWorkItem))
  )
  .addError(HttpApiError.NotFound)
  .addError(HttpApiError.ServiceUnavailable)
  .addError(DocumentNotFound)
  .addError(ChatRejected)
  .middleware(Authentication) {}
