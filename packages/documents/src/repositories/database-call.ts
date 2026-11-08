import {
  DocumentConflict,
  DocumentInvalid,
  DocumentNotFound,
  DocumentStorageFailed,
} from "@avazal/schema/documents/documents";
import { Effect } from "effect";

const isDocumentOutcome = (
  cause: unknown
): cause is DocumentConflict | DocumentInvalid | DocumentNotFound =>
  cause instanceof DocumentConflict ||
  cause instanceof DocumentInvalid ||
  cause instanceof DocumentNotFound;

export const databaseCall = <A>(run: () => Promise<A>) =>
  Effect.tryPromise({ try: run, catch: (cause) => cause }).pipe(
    Effect.tapError((cause) =>
      isDocumentOutcome(cause)
        ? Effect.void
        : Effect.logError("Document database call failed", cause)
    ),
    Effect.mapError((cause) =>
      isDocumentOutcome(cause)
        ? cause
        : new DocumentStorageFailed({
            reason: "Document database operation failed",
          })
    )
  );
