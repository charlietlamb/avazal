import type { Documents } from "@avazal/documents/documents";
import {
  type DocumentId,
  DocumentNotFound,
} from "@avazal/schema/documents/documents";
import type { Member } from "@avazal/schema/principal";
import type { WorkItemId } from "@avazal/schema/tasks/work";
import type { WorkDocument } from "@avazal/schema/tasks/work-documents";
import { HttpApiError } from "@effect/platform";
import { Effect } from "effect";
import type { workDocumentsStore } from "./work-documents-store";

export const readWorkDocument = (
  documents: typeof Documents.Service,
  member: Member,
  id: DocumentId
) =>
  documents.read(member, id).pipe(
    Effect.flatMap(({ node }) =>
      node.kind === "file"
        ? Effect.succeed(node)
        : Effect.fail(new DocumentNotFound())
    ),
    Effect.catchTags({
      DocumentConflict: () =>
        Effect.fail(new HttpApiError.ServiceUnavailable()),
      DocumentInvalid: () => Effect.fail(new HttpApiError.ServiceUnavailable()),
      DocumentStorageFailed: () =>
        Effect.fail(new HttpApiError.ServiceUnavailable()),
    })
  );

export const readWorkDocuments = (
  links: ReturnType<typeof workDocumentsStore>,
  documents: typeof Documents.Service,
  member: Member,
  id: WorkItemId
) =>
  Effect.flatMap(links.list(member.organizationId, id), (rows) =>
    Effect.forEach(
      rows,
      ({ documentId }): Effect.Effect<WorkDocument> =>
        readWorkDocument(documents, member, documentId).pipe(
          Effect.map((node) => ({ _tag: "Readable" as const, node })),
          Effect.catchTags({
            DocumentNotFound: () =>
              Effect.succeed({ _tag: "Restricted" as const, documentId }),
            ServiceUnavailable: () =>
              Effect.succeed({ _tag: "Restricted" as const, documentId }),
          })
        ),
      { concurrency: 4 }
    )
  );
