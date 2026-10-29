import { Cipher } from "@avazal/crypto/cipher";
import { orgScope } from "@avazal/crypto/scope";
import {
  DocumentConflict,
  DocumentInvalid,
  DocumentNotFound,
  DocumentStorageFailed,
  FileNode,
} from "@avazal/schema/documents";
import { Effect, Schema } from "effect";
import type { NodeRow } from "../repository";
import { FileNodes } from "./sealed-registry";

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
export const documentCodec = Effect.gen(function* () {
  const cipher = yield* Cipher;
  return {
    sealName: (org: string, id: string, name: string) =>
      cipher
        .seal(
          orgScope(org),
          FileNodes.aad("name", { id, organizationId: org }),
          new TextEncoder().encode(name)
        )
        .pipe(
          Effect.mapError(
            () =>
              new DocumentStorageFailed({
                reason: "Document name could not be stored",
              })
          )
        ),
    node: (row: NodeRow) =>
      Effect.gen(function* () {
        const bytes = yield* cipher
          .open(FileNodes.aad("name", row), row.name)
          .pipe(
            Effect.mapError(
              () =>
                new DocumentStorageFailed({
                  reason: "Document name could not be read",
                })
            )
          );
        return yield* Schema.decodeUnknown(FileNode)({
          ...row,
          name: new TextDecoder().decode(bytes),
          updatedAt: row.updatedAt.toISOString(),
        }).pipe(Effect.orDie);
      }),
  };
});
