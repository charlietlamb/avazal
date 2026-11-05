import {
  DocumentConflict,
  DocumentInvalid,
  DocumentNotFound,
  DocumentStorageFailed,
} from "@avazal/schema/documents";
import { Effect } from "effect";

export const databaseCall = <A>(run: () => Promise<A>) =>
  Effect.tryPromise({
    try: run,
    catch: (cause) =>
      cause instanceof DocumentConflict ||
      cause instanceof DocumentInvalid ||
      cause instanceof DocumentNotFound
        ? cause
        : new DocumentStorageFailed({
            reason: "Document database operation failed",
          }),
  });
