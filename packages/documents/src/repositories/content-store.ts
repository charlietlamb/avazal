import { Cipher } from "@avazal/crypto/cipher";
import { orgScope } from "@avazal/crypto/scope";
import { DocumentStorageFailed } from "@avazal/schema/documents";
import { Config, Context, Effect, Layer, Option } from "effect";
import { Files } from "files-sdk";
import { s3 } from "files-sdk/s3";

export class DocumentContentStore extends Context.Tag(
  "@avazal/documents/ContentStore"
)<
  DocumentContentStore,
  {
    readonly put: (
      organizationId: string,
      key: string,
      markdown: string
    ) => Effect.Effect<void, DocumentStorageFailed>;
    readonly get: (key: string) => Effect.Effect<string, DocumentStorageFailed>;
  }
>() {}
export const revisionObjectKey = (revision: {
  readonly documentId: string;
  readonly id: string;
  readonly organizationId: string;
}) =>
  `org/${revision.organizationId}/documents/${revision.documentId}/revisions/${revision.id}/body.enc`;
export const planObjectKey = (op: {
  readonly documentId: string;
  readonly id: string;
  readonly organizationId: string;
}) =>
  `org/${op.organizationId}/documents/${op.documentId}/operations/${op.id}/plan.enc`;
const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });
const failed = () =>
  new DocumentStorageFailed({
    reason: "Document content could not be stored or read",
  });
const aad = (key: string) => `document_content:${key}`;
export const makeDocumentContentStore = (
  files: Pick<Files, "upload" | "download">
) =>
  Effect.gen(function* () {
    const cipher = yield* Cipher;
    return DocumentContentStore.of({
      put: (organizationId, key, markdown) =>
        Effect.gen(function* () {
          const bytes = yield* cipher.seal(
            orgScope(organizationId),
            aad(key),
            encoder.encode(markdown)
          );
          yield* Effect.tryPromise({
            try: (signal) =>
              files.upload(key, bytes, {
                contentType: "application/octet-stream",
                retries: 0,
                signal,
              }),
            catch: (cause) => cause,
          });
        }).pipe(
          Effect.tapErrorCause((cause) =>
            Effect.logWarning("Document content could not be stored", cause)
          ),
          Effect.mapError(failed),
          Effect.withSpan("DocumentContentStore.put")
        ),
      get: (key) =>
        Effect.gen(function* () {
          const bytes = yield* Effect.tryPromise({
            try: async (signal) =>
              new Uint8Array(
                await (
                  await files.download(key, { signal, retries: 0 })
                ).arrayBuffer()
              ),
            catch: (cause) => cause,
          });
          const plain = yield* cipher.open(aad(key), bytes);
          return yield* Effect.try({
            try: () => decoder.decode(plain),
            catch: (cause) => cause,
          });
        }).pipe(
          Effect.tapErrorCause((cause) =>
            Effect.logWarning("Document content could not be read", cause)
          ),
          Effect.mapError(failed),
          Effect.withSpan("DocumentContentStore.get")
        ),
    });
  });
export const DocumentContentStoreLive = Layer.scoped(
  DocumentContentStore,
  Effect.gen(function* () {
    const bucket = yield* Config.string("DOCUMENTS_BUCKET").pipe(
      Config.orElse(() =>
        Config.string("ATTACHMENTS_BUCKET").pipe(
          Config.withDefault("mail-attachments")
        )
      )
    );
    const region = yield* Config.string("AWS_REGION").pipe(
      Config.withDefault("us-east-2")
    );
    const endpoint = yield* Config.option(Config.string("AWS_ENDPOINT_URL_S3"));
    const files = yield* Effect.acquireRelease(
      Effect.sync(
        () =>
          new Files({
            adapter: s3({
              bucket,
              region,
              ...Option.match(endpoint, {
                onNone: () => ({}),
                onSome: (value) => ({ endpoint: value, forcePathStyle: true }),
              }),
            }),
            retries: 0,
            timeout: 15_000,
          })
      ),
      (value) => Effect.sync(() => value.raw.destroy())
    );
    return yield* makeDocumentContentStore(files);
  })
);
