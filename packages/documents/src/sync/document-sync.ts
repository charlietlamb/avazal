import type {
  Document,
  DocumentError,
  DocumentId,
  DocumentOperationId,
} from "@avazal/schema/documents/documents";
import type {
  DocumentOperation,
  DocumentSourceRef,
  PublishDocument,
} from "@avazal/schema/documents/sync";
import type { Member } from "@avazal/schema/principal";
import { Context, type Duration, type Effect, type Option } from "effect";
export class DocumentSync extends Context.Tag("@avazal/documents/Sync")<
  DocumentSync,
  {
    readonly connect: (
      member: Member,
      source: DocumentSourceRef
    ) => Effect.Effect<Document, DocumentError>;
    readonly refresh: (
      member: Member,
      id: DocumentId
    ) => Effect.Effect<Document, DocumentError>;
    readonly publish: (
      member: Member,
      request: PublishDocument
    ) => Effect.Effect<DocumentOperation, DocumentError>;
    readonly operation: (
      member: Member,
      id: DocumentId,
      operationId: DocumentOperationId
    ) => Effect.Effect<DocumentOperation, DocumentError>;
    readonly process: (
      operationId: DocumentOperationId
    ) => Effect.Effect<void, DocumentError>;
    readonly refreshSource: (
      workspaceId: string,
      remoteObjectId: string
    ) => Effect.Effect<void, DocumentError>;
    readonly refreshAll: () => Effect.Effect<
      Option.Option<Duration.Duration>,
      DocumentError
    >;
    readonly recover: () => Effect.Effect<
      Option.Option<Duration.Duration>,
      DocumentError
    >;
    readonly sweepRevisions: () => Effect.Effect<number, DocumentError>;
  }
>() {}
