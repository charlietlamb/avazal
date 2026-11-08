import { Database } from "@avazal/db/client";
import { chatWorkspace } from "@avazal/db/schema";
import { DocumentNotFound } from "@avazal/schema/documents/documents";
import {
  localstackS3Options,
  localstackUrl,
} from "@avazal/testing/aws/localstack";
import { makeTestBucket } from "@avazal/testing/aws/test-bucket";
import { Effect, Layer } from "effect";
import { Files } from "files-sdk";
import { s3 } from "files-sdk/s3";
import {
  DocumentContentStore,
  makeDocumentContentStore,
} from "../src/repositories/content-store";
import { DocumentSourceAccess } from "../src/sources/source-access";
export const localstackFiles = Effect.gen(function* () {
  const bucket = yield* makeTestBucket;
  const endpoint = yield* localstackUrl;
  const files = yield* Effect.acquireRelease(
    Effect.sync(
      () =>
        new Files({
          adapter: s3({
            bucket: bucket.bucket,
            ...localstackS3Options(endpoint),
          }),
          retries: 0,
        })
    ),
    (value) => Effect.sync(() => value.raw.destroy())
  );
  return { bucket, files };
});
export const TestDocumentContentStore = Layer.scoped(
  DocumentContentStore,
  Effect.flatMap(localstackFiles, ({ files }) =>
    makeDocumentContentStore(files)
  )
);
export const DocumentSourceAccessDenied = Layer.succeed(DocumentSourceAccess, {
  check: () =>
    Effect.fail(new DocumentNotFound()).pipe(
      Effect.withSpan("DocumentSourceAccess.check")
    ),
});
export const seedChatWorkspace = (organizationId: string, id: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.insert(chatWorkspace).values({
        id,
        organizationId,
        provider: "slack",
        externalId: `T${id}`,
        name: new Uint8Array(),
        status: "live",
        createdAt: new Date(0),
        updatedAt: new Date(0),
      })
    )
  );
