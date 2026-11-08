import { orgScope } from "@avazal/crypto/scopes/scope";
import { Cipher } from "@avazal/crypto/sealing/cipher";
import {
  DocumentStorageFailed,
  FileNode,
} from "@avazal/schema/documents/documents";
import { Effect, Schema } from "effect";
import type { NodeRow } from "../repository";
import { FileNodes } from "./sealed-registry";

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
