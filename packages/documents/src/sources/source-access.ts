import type { documentBinding } from "@avazal/db/schema";
import type { DocumentError } from "@avazal/schema/documents/documents";
import type { Member } from "@avazal/schema/principal";
import { Context, type Effect } from "effect";
export class DocumentSourceAccess extends Context.Tag(
  "@avazal/documents/SourceAccess"
)<
  DocumentSourceAccess,
  {
    readonly check: (
      member: Member,
      binding: typeof documentBinding.$inferSelect,
      revalidate?: boolean
    ) => Effect.Effect<
      { readonly canWrite: boolean; readonly url: string | null },
      DocumentError
    >;
  }
>() {}
