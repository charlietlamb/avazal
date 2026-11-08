import type {
  ArchiveDocument,
  CreateDocument,
  Document,
  DocumentError,
  DocumentId,
  DocumentRevision,
  DocumentRevisionContent,
  DocumentRevisionId,
  FileNode,
  MoveDocument,
  RestoreDocument,
  SaveDocument,
  SaveDocumentDraft,
} from "@avazal/schema/documents/documents";
import type { Member } from "@avazal/schema/principal";
import { Context, type Effect } from "effect";
export class Documents extends Context.Tag("@avazal/documents/Documents")<
  Documents,
  {
    readonly list: (
      member: Member
    ) => Effect.Effect<readonly FileNode[], DocumentError>;
    readonly read: (
      member: Member,
      id: DocumentId
    ) => Effect.Effect<Document, DocumentError>;
    readonly create: (
      member: Member,
      input: CreateDocument
    ) => Effect.Effect<FileNode, DocumentError>;
    readonly save: (
      member: Member,
      input: SaveDocument
    ) => Effect.Effect<Document, DocumentError>;
    readonly move: (
      member: Member,
      input: MoveDocument
    ) => Effect.Effect<FileNode, DocumentError>;
    readonly archive: (
      member: Member,
      input: ArchiveDocument
    ) => Effect.Effect<void, DocumentError>;
    readonly revision: (
      member: Member,
      id: DocumentId,
      revisionId: DocumentRevisionId
    ) => Effect.Effect<DocumentRevisionContent, DocumentError>;
    readonly restore: (
      member: Member,
      input: RestoreDocument
    ) => Effect.Effect<Document, DocumentError>;
    readonly history: (
      member: Member,
      id: DocumentId
    ) => Effect.Effect<readonly DocumentRevision[], DocumentError>;
    readonly resolveDraft: (
      member: Member,
      input: SaveDocumentDraft
    ) => Effect.Effect<Document, DocumentError>;
    readonly saveDraft: (
      member: Member,
      input: SaveDocumentDraft
    ) => Effect.Effect<Document, DocumentError>;
  }
>() {}
