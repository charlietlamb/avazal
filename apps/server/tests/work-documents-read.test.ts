import { describe, expect, test } from "bun:test";
import type { Documents } from "@avazal/documents/documents";
import {
  type DocumentError,
  type DocumentId,
  DocumentNotFound,
  DocumentStorageFailed,
} from "@avazal/schema/documents/documents";
import type { Member } from "@avazal/schema/principal";
import type { WorkItemId } from "@avazal/schema/tasks/work";
import { Effect, Either } from "effect";
import { readWorkDocuments } from "../src/routes/work-documents-read";
import type { workDocumentsStore } from "../src/routes/work-documents-store";

const DOCUMENT = "doc-1" as DocumentId;

const read = (failure: DocumentError) =>
  Effect.runPromise(
    readWorkDocuments(
      {
        list: () => Effect.succeed([{ documentId: DOCUMENT }]),
      } as unknown as ReturnType<typeof workDocumentsStore>,
      {
        read: () => Effect.fail(failure),
      } as unknown as typeof Documents.Service,
      { organizationId: "org-1" } as Member,
      "work-1" as WorkItemId
    ).pipe(Effect.either)
  );

describe("readWorkDocuments", () => {
  test("a document the member cannot read stays Restricted", async () => {
    expect(await read(new DocumentNotFound())).toEqual(
      Either.right([{ _tag: "Restricted", documentId: DOCUMENT }])
    );
  });

  test("a storage failure is a retryable 503, not a Restricted document", async () => {
    const result = await read(
      new DocumentStorageFailed({
        reason: "Document database operation failed",
      })
    );
    expect(Either.isLeft(result)).toBe(true);
    expect(result).toMatchObject({ left: { _tag: "ServiceUnavailable" } });
  });
});
