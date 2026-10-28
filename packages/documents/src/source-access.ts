import type { documentBinding } from "@avazal/db/schema";
import { type DocumentError, DocumentNotFound } from "@avazal/schema/documents";
import type { Member } from "@avazal/schema/principal";
import { Context, Effect, Layer } from "effect";
export class DocumentSourceAccess extends Context.Tag(
  "@avazal/documents/SourceAccess"
)<
  DocumentSourceAccess,
  {
    readonly check: (
      member: Member,
      binding: typeof documentBinding.$inferSelect
    ) => Effect.Effect<
      { readonly canWrite: boolean; readonly url: string | null },
      DocumentError
    >;
  }
>() {}
export const DocumentSourceAccessDenied = Layer.succeed(DocumentSourceAccess, {
  check: () =>
    Effect.fail(new DocumentNotFound()).pipe(
      Effect.withSpan("DocumentSourceAccess.check")
    ),
});
