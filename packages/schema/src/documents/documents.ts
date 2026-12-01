import { HttpApiSchema } from "@effect/platform";
import { identity, Option, Schema } from "effect";
import { ConversationKind } from "../chat/chat";
import { ChatWorkspaceId, ConversationId } from "../chat/ids";
import { PrefixedId } from "../ids/prefixed-id";

export const DocumentId = PrefixedId(
  "doc_",
  "DocumentId",
  "Document or folder"
);
export type DocumentId = typeof DocumentId.Type;
export const DocumentRevisionId = PrefixedId(
  "drev_",
  "DocumentRevisionId",
  "Document revision"
);
export type DocumentRevisionId = typeof DocumentRevisionId.Type;
export const DocumentOperationId = PrefixedId(
  "dop_",
  "DocumentOperationId",
  "Document edit"
);
export type DocumentOperationId = typeof DocumentOperationId.Type;
export const DocumentName = Schema.Trimmed.pipe(
  Schema.minLength(1),
  Schema.maxLength(255)
);
export const Markdown = Schema.String.pipe(Schema.maxLength(1_000_000));
export const FileNodeKind = Schema.Literal("file", "folder");
export type FileNodeKind = typeof FileNodeKind.Type;
export const DocumentRevisionOrigin = Schema.Literal(
  "native",
  "draft",
  "remote"
);
export type DocumentRevisionOrigin = typeof DocumentRevisionOrigin.Type;
export const FileSource = Schema.Struct({
  provider: Schema.String,
  conversationId: Schema.NullOr(ConversationId),
  channel: Schema.NullOr(
    Schema.Struct({ name: Schema.String, kind: ConversationKind })
  ),
});
export type FileSource = typeof FileSource.Type;
export const FileNode = Schema.Struct({
  id: DocumentId,
  parentId: Schema.NullOr(DocumentId),
  name: Schema.String,
  kind: FileNodeKind,
  revisionId: Schema.NullOr(DocumentRevisionId),
  version: Schema.Int,
  updatedAt: Schema.String,
  source: Schema.optional(FileSource),
}).annotations({
  identifier: "FileNode",
  description: "A document or folder in the file tree.",
});
export type FileNode = typeof FileNode.Type;
export const DocumentDraft = Schema.Struct({
  revisionId: DocumentRevisionId,
  baseRevisionId: DocumentRevisionId,
  generation: Schema.Int,
  markdown: Markdown,
});
export type DocumentDraft = typeof DocumentDraft.Type;
const isChatWorkspaceId = Schema.is(ChatWorkspaceId);
/* A binding with a malformed workspace id loses the id, not the document. */
const SourceWorkspaceId = Schema.optionalToOptional(
  Schema.String,
  ChatWorkspaceId,
  { decode: Option.filter(isChatWorkspaceId), encode: identity }
);
export const DocumentSource = Schema.Struct({
  provider: Schema.String,
  remoteId: Schema.String.annotations({
    description:
      "The document's id at its provider, such as a Slack canvas file id.",
  }),
  url: Schema.NullOr(Schema.String),
  canWrite: Schema.Boolean,
  workspaceId: SourceWorkspaceId.annotations({
    description:
      "The Slack workspace a canvas is in, a chws_ id from workspaces_list.",
  }),
});
export const Document = Schema.Struct({
  node: FileNode,
  markdown: Markdown,
  draft: Schema.NullOr(DocumentDraft),
  source: Schema.NullOr(DocumentSource),
}).annotations({
  identifier: "Document",
  description: "A document's file node, markdown, open draft and source.",
});
export type Document = typeof Document.Type;
export const DocumentRevision = Schema.Struct({
  id: DocumentRevisionId,
  parentRevisionId: Schema.NullOr(DocumentRevisionId),
  actorId: Schema.String.annotations({
    description: "Who made the revision.",
  }),
  origin: DocumentRevisionOrigin,
  createdAt: Schema.String,
});
export type DocumentRevision = typeof DocumentRevision.Type;
export const CreateDocument = Schema.Struct({
  parentId: Schema.NullOr(DocumentId),
  name: DocumentName,
  kind: FileNodeKind,
  markdown: Schema.optional(Markdown),
});
export type CreateDocument = typeof CreateDocument.Type;
export const SaveDocument = Schema.Struct({
  id: DocumentId,
  expectedRevisionId: DocumentRevisionId,
  markdown: Markdown,
});
export type SaveDocument = typeof SaveDocument.Type;
export const MoveDocument = Schema.Struct({
  id: DocumentId,
  parentId: Schema.NullOr(DocumentId),
  name: DocumentName,
  expectedVersion: Schema.Int,
});
export type MoveDocument = typeof MoveDocument.Type;
export const ArchiveDocument = Schema.Struct({
  id: DocumentId,
  expectedVersion: Schema.Int,
});
export type ArchiveDocument = typeof ArchiveDocument.Type;
export const SaveDocumentDraft = Schema.Struct({
  id: DocumentId,
  baseRevisionId: DocumentRevisionId,
  expectedGeneration: Schema.Int.pipe(Schema.nonNegative()),
  markdown: Markdown,
});
export type SaveDocumentDraft = typeof SaveDocumentDraft.Type;
export const DocumentOperationState = Schema.Literal(
  "queued",
  "applying",
  "unknown",
  "conflict",
  "verified",
  "failed"
);
export type DocumentOperationState = typeof DocumentOperationState.Type;
export class DocumentNotFound extends Schema.TaggedError<DocumentNotFound>()(
  "DocumentNotFound",
  {},
  HttpApiSchema.annotations({ status: 404 })
) {}
export class DocumentConflict extends Schema.TaggedError<DocumentConflict>()(
  "DocumentConflict",
  { reason: Schema.String },
  HttpApiSchema.annotations({ status: 409 })
) {}
export class DocumentInvalid extends Schema.TaggedError<DocumentInvalid>()(
  "DocumentInvalid",
  { reason: Schema.String },
  HttpApiSchema.annotations({ status: 422 })
) {}
export class DocumentStorageFailed extends Schema.TaggedError<DocumentStorageFailed>()(
  "DocumentStorageFailed",
  { reason: Schema.String },
  HttpApiSchema.annotations({ status: 502 })
) {}
export type DocumentError =
  | DocumentNotFound
  | DocumentConflict
  | DocumentInvalid
  | DocumentStorageFailed;

export const DocumentRevisionContent = Schema.Struct({
  revision: DocumentRevision,
  markdown: Markdown,
});
export type DocumentRevisionContent = typeof DocumentRevisionContent.Type;
export const RestoreDocument = Schema.Struct({
  id: DocumentId,
  revisionId: DocumentRevisionId,
  expectedRevisionId: DocumentRevisionId,
  expectedGeneration: Schema.Int.pipe(Schema.nonNegative()),
});
export type RestoreDocument = typeof RestoreDocument.Type;
