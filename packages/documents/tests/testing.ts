import { Database } from "@avazal/db/client";
import { chatWorkspace } from "@avazal/db/schema";
import { localstackS3Options, localstackUrl } from "@avazal/testing/localstack";
import { makeTestBucket } from "@avazal/testing/test-bucket";
import { Effect, Layer } from "effect";
import { Files } from "files-sdk";
import { s3 } from "files-sdk/s3";
import { DocumentsLive } from "../src/documents-live";
import {
  DocumentContentStore,
  makeDocumentContentStore,
} from "../src/repositories/content-store";
import { DocumentSourceAccessDenied } from "../src/source-access";
export const TestDocumentContentStore = Layer.scoped(
  DocumentContentStore,
  Effect.gen(function* () {
    const { bucket } = yield* makeTestBucket;
    const endpoint = yield* localstackUrl;
    const files = yield* Effect.acquireRelease(
      Effect.sync(
        () =>
          new Files({
            adapter: s3({
              bucket,
              ...localstackS3Options(endpoint),
            }),
            retries: 0,
          })
      ),
      (value) => Effect.sync(() => value.raw.destroy())
    );
    return yield* makeDocumentContentStore(files);
  })
);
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
export const TestDocuments = DocumentsLive.pipe(
  Layer.provideMerge(TestDocumentContentStore),
  Layer.provide(DocumentSourceAccessDenied)
);
