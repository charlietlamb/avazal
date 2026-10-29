import { expect, test } from "bun:test";
import { CryptoMemoryLive } from "@avazal/crypto/layers";
import { makeTestBucket } from "@avazal/testing/test-bucket";
import { localstackUrl } from "@avazal/testing/test-queue";
import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { Effect, Either } from "effect";
import { Files } from "files-sdk";
import { s3 } from "files-sdk/s3";
import { makeDocumentContentStore } from "../src/repositories/content-store";

test(
  "Files SDK stores ciphertext in S3 and rejects substitution across keys",
  () =>
    Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const bucket = yield* makeTestBucket;
          const endpoint = yield* localstackUrl;
          const files = yield* Effect.acquireRelease(
            Effect.sync(
              () =>
                new Files({
                  adapter: s3({
                    bucket: bucket.bucket,
                    endpoint,
                    forcePathStyle: true,
                    region: "us-east-2",
                    credentials: {
                      accessKeyId: "test",
                      secretAccessKey: "test",
                    },
                  }),
                  retries: 0,
                })
            ),
            (value) => Effect.sync(() => value.raw.destroy())
          );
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
