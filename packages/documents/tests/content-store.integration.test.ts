import { expect, test } from "bun:test";
import { CryptoMemoryLive } from "@avazal/crypto/layers";
import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { Effect, Either, Logger } from "effect";
import { makeDocumentContentStore } from "../src/repositories/content-store";
import { localstackFiles } from "./testing";

test(
  "Files SDK stores ciphertext in S3 and rejects substitution across keys",
  () =>
    Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const { bucket, files } = yield* localstackFiles;
          const store = yield* makeDocumentContentStore(files);
          const key =
            "org/org_test/documents/doc_one/revisions/drev_one/body.enc";
          const other =
            "org/org_test/documents/doc_two/revisions/drev_two/body.enc";
          yield* store.put(
            "org_test",
            key,
            "# Confidential 🦦\n\nKeep bytes unchanged.\n"
          );
          expect(yield* store.get(key)).toBe(
            "# Confidential 🦦\n\nKeep bytes unchanged.\n"
          );
          const ciphertext = yield* Effect.promise(async () =>
            (
              await bucket.client.send(
                new GetObjectCommand({ Bucket: bucket.bucket, Key: key })
              )
            ).Body?.transformToByteArray()
          );
          expect(new TextDecoder().decode(ciphertext)).not.toContain(
            "Confidential"
          );
          yield* Effect.promise(() =>
            bucket.client.send(
              new PutObjectCommand({
                Bucket: bucket.bucket,
                Key: other,
                Body: ciphertext,
              })
            )
          );
          const substituted = yield* store.get(other).pipe(Effect.either);
          expect(Either.isLeft(substituted) && substituted.left._tag).toBe(
            "DocumentStorageFailed"
          );
          const missing = yield* store.get("missing").pipe(Effect.either);
          expect(Either.isLeft(missing) && missing.left._tag).toBe(
            "DocumentStorageFailed"
          );
        })
      ).pipe(Effect.provide(CryptoMemoryLive))
    ),
  30_000
);

test(
  "a missing S3 object logs NoSuchKey with its status",
  () =>
    Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const lines: string[] = [];
          const { files } = yield* localstackFiles;
          const store = yield* makeDocumentContentStore(files);
          yield* store
            .get("org/org_test/documents/doc/revisions/drev/body.enc")
            .pipe(
              Effect.either,
              Effect.provide(
                Logger.replace(
                  Logger.defaultLogger,
                  Logger.map(Logger.logfmtLogger, (line) => lines.push(line))
                )
              )
            );
          const [line] = lines;
          expect(line).toContain("storageCode=NotFound");
          expect(line).toContain("s3Error=NoSuchKey");
          expect(line).toContain("s3Status=404");
        })
      ).pipe(Effect.provide(CryptoMemoryLive))
    ),
  30_000
);
