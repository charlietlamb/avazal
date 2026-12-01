import { HttpApiError, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { DocumentsApi } from "../api/documents";
import {
  ArchiveDocument,
  CreateDocument,
  Document,
  DocumentId,
  DocumentNotFound,
  DocumentOperationId,
  DocumentRevision,
  DocumentRevisionId,
  DocumentStorageFailed,
  FileNode,
  MoveDocument,
  RestoreDocument,
  SaveDocument,
  SaveDocumentDraft,
} from "../documents/documents";
import { PublishDocument } from "../documents/sync";
import { DocumentWorkItem } from "../tasks/work-documents";
import { AgentAuthentication } from "./agent-authentication";
import { endpointOf, rpc, rpcFrom, rpcList } from "./rpc";

const DocumentRef = Schema.Struct({
  id: DocumentId.annotations({
    description: "The doc_ id from documents_list, search_query or a link.",
  }),
});

const DocumentContext = Schema.Struct({
  document: Document,
  folders: Schema.Array(FileNode).annotations({
    description: "The folders it sits in, outermost first.",
  }),
  workItems: Schema.Array(DocumentWorkItem).annotations({
    description:
      "Slack List items the document is attached to. Read one with work_get.",
  }),
});

export class PublicDocumentsApi extends HttpApiGroup.make("documents")
  .add(
    rpcList("documents", "list", endpointOf(DocumentsApi, "list"), {
      scope: "documents:read",
      risk: "read",
      summary: "List documents and folders",
      description:
        "Documents and folders you can see, including Slack canvases opened in Avazal, most recently updated first. parentId is the folder each one is in, null at the top level. Filter by parentId to list one folder, or by query to find names containing some text. Read one with documents_get or documents_context.",
      item: FileNode,
      filters: {
        parentId: Schema.optional(Schema.NullOr(DocumentId)).annotations({
          description:
            "Only what is directly inside this folder. null lists the top level.",
        }),
        query: Schema.optional(Schema.NonEmptyTrimmedString).annotations({
          description: "Only names containing this text, ignoring case.",
        }),
      },
    })
  )
  .add(
    rpcFrom("documents", "get", endpointOf(DocumentsApi, "read"), {
      scope: "documents:read",
      risk: "read",
      summary: "Read a document",
      resource: "documents",
      description:
        "A document's markdown, its node (name, folder, version and revisionId) and, for a Slack canvas, its source. draft holds your unpublished canvas edit, if any.",
    }).setPayload(DocumentRef)
  )
  .add(
    rpc("documents", "context", {
      scope: "documents:read",
      risk: "read",
      summary: "Read a document with its context",
      resource: "document-context",
      description:
        "Everything documents_get returns, plus the folders the document is in and the Slack List items it is attached to. Use this to understand what a document is for before working on it.",
    })
      .setPayload(DocumentRef)
      .addSuccess(DocumentContext)
      .addError(DocumentNotFound)
      .addError(DocumentStorageFailed)
      .addError(HttpApiError.ServiceUnavailable)
  )
  .add(
    rpcFrom("documents", "create", endpointOf(DocumentsApi, "create"), {
      scope: "documents:write",
      risk: "inApp",
      summary: "Create a document or folder",
      description:
        "kind is file for a document or folder for a folder. parentId is the folder to create it in, from documents_list, or null for the top level. markdown is the document's first content.",
    }).setPayload(CreateDocument)
  )
  .add(
    rpcFrom("documents", "update", endpointOf(DocumentsApi, "save"), {
      scope: "documents:write",
      risk: "inApp",
      summary: "Replace a document's content",
      description:
        "Replaces the markdown of an Avazal document. Pass the revisionId from documents_get as expectedRevisionId; if someone saved since, the call fails with DocumentConflict, so read again and retry. A Slack canvas is edited with documents_draft and documents_publish instead.",
    }).setPayload(SaveDocument)
  )
  .add(
    rpcFrom("documents", "move", endpointOf(DocumentsApi, "move"), {
      scope: "documents:write",
      risk: "inApp",
      summary: "Rename or move a document or folder",
      description:
        "Sets the name and the folder (parentId, null for the top level) in one call; pass the current values for whichever you keep. expectedVersion is node.version from documents_list or documents_get.",
    }).setPayload(MoveDocument)
  )
  .add(
    rpcFrom("documents", "delete", endpointOf(DocumentsApi, "archive"), {
      scope: "documents:write",
      risk: "inApp",
      summary: "Delete a document or folder",
      description:
        "Removes it from everyone's documents in Avazal. expectedVersion is node.version from documents_list or documents_get.",
    }).setPayload(ArchiveDocument)
  )
  .add(
    rpcList("documents", "history", endpointOf(DocumentsApi, "history"), {
      scope: "documents:read",
      risk: "read",
      summary: "List a document's revisions",
      description:
        "Every saved version of a document, newest first, with who made it. origin is native for an Avazal save, draft for an unpublished canvas edit and remote for a change made in Slack. Read one with documents_revision.",
      item: DocumentRevision,
      filters: DocumentRef.fields,
    })
  )
  .add(
    rpcFrom("documents", "revision", endpointOf(DocumentsApi, "revision"), {
      scope: "documents:read",
      risk: "read",
      summary: "Read an earlier revision",
      resource: "document-revisions",
      description:
        "The markdown of one revision of a document. revisionId comes from documents_history.",
    }).setPayload(
      Schema.Struct({ ...DocumentRef.fields, revisionId: DocumentRevisionId })
    )
  )
  .add(
    rpcFrom("documents", "restore", endpointOf(DocumentsApi, "restore"), {
      scope: "documents:write",
      risk: "inApp",
      summary: "Restore an earlier revision",
      description:
        "Brings back the content of revisionId from documents_history. Pass the document's current node.revisionId as expectedRevisionId and draft.generation as expectedGeneration (0 when draft is null), both from documents_get. A Slack canvas gets the old text as your draft; nothing reaches Slack until documents_publish.",
    }).setPayload(RestoreDocument)
  )
  .add(
    rpcFrom("documents", "draft", endpointOf(DocumentsApi, "saveDraft"), {
      scope: "documents:write",
      risk: "inApp",
      summary: "Save a draft of a Slack canvas",
      description:
        "Saves new markdown for a Slack canvas as your draft in Avazal; Slack is unchanged until documents_publish. From documents_get, pass draft.baseRevisionId (or node.revisionId when draft is null) as baseRevisionId and draft.generation (or 0) as expectedGeneration. If the canvas changed in Slack since your draft began, the call fails with DocumentConflict; save the merged text with documents_resolve.",
    }).setPayload(SaveDocumentDraft)
  )
  .add(
    rpcFrom("documents", "resolve", endpointOf(DocumentsApi, "resolveDraft"), {
      scope: "documents:write",
      risk: "inApp",
      summary: "Resolve a conflicting canvas draft",
      description:
        "Replaces your draft with merged markdown on top of the canvas's latest revision. Pass node.revisionId from a fresh documents_get as baseRevisionId and draft.generation as expectedGeneration.",
    }).setPayload(SaveDocumentDraft)
  )
  .add(
    rpcFrom("documents", "publish", endpointOf(DocumentsApi, "publish"), {
      scope: "documents:write",
      risk: "outward",
      summary: "Publish a canvas draft to Slack",
      description:
        "Writes your draft to the Slack canvas, where everyone with access sees it. expectedGeneration is draft.generation from documents_get. bodyWrite is replace-document to replace the body, or append-only to only add to the end. Reuse idempotencyKey to retry safely. Returns an operation; follow it with documents_operation until its state is verified, conflict or failed.",
    }).setPayload(PublishDocument)
  )
  .add(
    rpcFrom("documents", "operation", endpointOf(DocumentsApi, "operation"), {
      scope: "documents:read",
      risk: "read",
      summary: "Check a canvas publish",
      description:
        "The state of a documents_publish operation: queued or applying while it runs, verified once Slack has it, conflict when the canvas changed in Slack first, failed or unknown otherwise. operationId is the id documents_publish returned.",
    }).setPayload(
      Schema.Struct({ ...DocumentRef.fields, operationId: DocumentOperationId })
    )
  )
  .add(
    rpcFrom("documents", "refresh", endpointOf(DocumentsApi, "refresh"), {
      scope: "documents:read",
      risk: "read",
      summary: "Pull a canvas's latest content from Slack",
      description:
        "Reads the Slack canvas again and returns the document as documents_get does. Use it after documents_publish settles or when the canvas may have changed in Slack.",
    }).setPayload(DocumentRef)
  )
  .middleware(AgentAuthentication) {}
