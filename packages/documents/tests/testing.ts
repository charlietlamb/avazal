import { makeTestBucket } from "@avazal/testing/test-bucket";
import { localstackUrl } from "@avazal/testing/test-queue";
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
              endpoint,
              forcePathStyle: true,
              region: "us-east-2",
              credentials: { accessKeyId: "test", secretAccessKey: "test" },
            }),
            retries: 0,
          })
      ),
      (value) => Effect.sync(() => value.raw.destroy())
    );
    return yield* makeDocumentContentStore(files);
  })
);
export const TestDocuments = DocumentsLive.pipe(
  Layer.provideMerge(TestDocumentContentStore),
  Layer.provide(DocumentSourceAccessDenied)
);
