import type { DocumentError } from "@avazal/schema/documents/documents";
import type {
  DocumentSnapshot,
  DocumentSourceRef,
  DocumentSourceStep,
  DocumentWritePlan,
  DocumentWriteRequest,
} from "@avazal/schema/documents/sync";
import type { Member } from "@avazal/schema/principal";
import { Context, type Effect, Schema } from "effect";
export class DocumentWriteRejected extends Schema.TaggedError<DocumentWriteRejected>()(
  "DocumentWriteRejected",
  { reason: Schema.String }
) {}

export class DocumentProviders extends Context.Tag(
  "@avazal/documents/Providers"
)<
  DocumentProviders,
  {
    readonly read: (
      member: Member,
      source: DocumentSourceRef
    ) => Effect.Effect<DocumentSnapshot, DocumentError>;
    readonly plan: (
      member: Member,
      source: DocumentSourceRef,
      request: DocumentWriteRequest
    ) => Effect.Effect<DocumentWritePlan, DocumentError>;
    readonly applyStep: (
      member: Member,
      source: DocumentSourceRef,
      step: DocumentSourceStep
    ) => Effect.Effect<void, DocumentError | DocumentWriteRejected>;
    readonly verify: (
      member: Member,
      source: DocumentSourceRef,
      expected: DocumentSnapshot
    ) => Effect.Effect<
      { readonly matches: boolean; readonly snapshot: DocumentSnapshot },
      DocumentError
    >;
  }
>() {}
