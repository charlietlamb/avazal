import { Schema } from "effect";
import { describedId } from "../ids/prefixed-id";
import {
  DocumentId,
  DocumentOperationId,
  DocumentOperationState,
  DocumentRevisionId,
  Markdown,
} from "./documents";
export const DocumentSourceRef = Schema.Struct({
  provider: Schema.String,
  workspaceId: Schema.String,
  remoteWorkspaceId: Schema.String,
  remoteObjectId: Schema.String,
  conversationId: Schema.NullOr(Schema.String),
});
export type DocumentSourceRef = typeof DocumentSourceRef.Type;
export const DocumentSnapshot = Schema.Struct({
  title: Schema.String,
  markdown: Markdown,
});
export type DocumentSnapshot = typeof DocumentSnapshot.Type;
const BlockId = Schema.NonEmptyString;
export const DocumentSourceStep = Schema.Union(
  Schema.TaggedStruct("ReplaceDocument", { markdown: Markdown }),
  Schema.TaggedStruct("Append", { markdown: Markdown }),
  Schema.TaggedStruct("Rename", { title: Schema.String }),
  Schema.TaggedStruct("ReplaceBlock", { id: BlockId, markdown: Markdown }),
  Schema.TaggedStruct("InsertAfter", { id: BlockId, markdown: Markdown }),
  Schema.TaggedStruct("InsertBefore", { id: BlockId, markdown: Markdown }),
  Schema.TaggedStruct("InsertAtStart", { markdown: Markdown }),
  Schema.TaggedStruct("DeleteBlock", { id: BlockId })
);
export type DocumentSourceStep = typeof DocumentSourceStep.Type;
export const DocumentWritePlan = Schema.Union(
  Schema.TaggedStruct("Ready", {
    remote: DocumentSnapshot,
    steps: Schema.Array(DocumentSourceStep),
    expected: Schema.optional(DocumentSnapshot),
    alternative: Schema.optional(DocumentSnapshot),
    overwritten: Schema.optional(Schema.Boolean),
  }),
  Schema.TaggedStruct("Unchanged", { remote: DocumentSnapshot }),
  Schema.TaggedStruct("Conflict", { remote: DocumentSnapshot }),
  Schema.TaggedStruct("Unsupported", { reason: Schema.String })
);
export type DocumentWritePlan = typeof DocumentWritePlan.Type;
export const DocumentBodyWrite = Schema.Literal(
  "append-only",
  "replace-document"
);
export type DocumentBodyWrite = typeof DocumentBodyWrite.Type;
export const DocumentWriteRequest = Schema.Struct({
  base: DocumentSnapshot,
  local: DocumentSnapshot,
  bodyWrite: DocumentBodyWrite,
});
export type DocumentWriteRequest = typeof DocumentWriteRequest.Type;
export const PublishDocument = Schema.Struct({
  id: DocumentId,
  expectedGeneration: describedId(
    Schema.Int.pipe(Schema.positive()),
    "The draft generation you read from documents_get. Publishing fails if the draft changed since."
  ),
  idempotencyKey: Schema.NonEmptyTrimmedString.pipe(Schema.maxLength(200)),
  bodyWrite: DocumentBodyWrite,
});
export type PublishDocument = typeof PublishDocument.Type;
export const DocumentOperation = Schema.Struct({
  id: DocumentOperationId,
  documentId: DocumentId,
  state: DocumentOperationState,
  nextStep: Schema.Int,
  revisionId: DocumentRevisionId,
  replacedRevisionId: Schema.optional(Schema.NullOr(DocumentRevisionId)),
  updatedAt: Schema.String,
});
export type DocumentOperation = typeof DocumentOperation.Type;
