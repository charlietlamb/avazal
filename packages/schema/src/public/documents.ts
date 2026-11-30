import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { DocumentsApi } from "../api/documents";
import {
  CreateDocument,
  DocumentId,
  FileNode,
  SaveDocument,
} from "../documents/documents";
import { AgentAuthentication } from "./agent-authentication";
import { endpointOf, rpcFrom, rpcList } from "./rpc";

const DocumentRef = Schema.Struct({ id: DocumentId });

export class PublicDocumentsApi extends HttpApiGroup.make("documents")
  .add(
    rpcList("documents", "list", endpointOf(DocumentsApi, "list"), {
      scope: "documents:read",
      risk: "read",
      summary: "List documents and folders",
      description:
        "Every document and folder, most recently updated first. parentId places each one in the folder tree.",
      item: FileNode,
    })
  )
  .add(
    rpcFrom("documents", "get", endpointOf(DocumentsApi, "read"), {
      scope: "documents:read",
      risk: "read",
      summary: "Read a document",
      resource: "documents",
      description:
        "Markdown content and the revisionId to pass when you update it.",
    }).setPayload(DocumentRef)
  )
  .add(
    rpcFrom("documents", "create", endpointOf(DocumentsApi, "create"), {
      scope: "documents:write",
      risk: "inApp",
      summary: "Create a document or folder",
    }).setPayload(CreateDocument)
  )
  .add(
    rpcFrom("documents", "update", endpointOf(DocumentsApi, "save"), {
      scope: "documents:write",
      risk: "inApp",
      summary: "Replace a document's content",
      description:
        "Pass the revisionId you read as expectedRevisionId; a stale revision is rejected so you never overwrite someone else's edit.",
    }).setPayload(SaveDocument)
  )
  .middleware(AgentAuthentication) {}
