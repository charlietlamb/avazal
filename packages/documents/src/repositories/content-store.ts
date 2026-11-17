import { attachmentsBucket, awsClient } from "@avazal/config";
import { orgScope } from "@avazal/crypto/scopes/scope";
import { Cipher } from "@avazal/crypto/sealing/cipher";
import { DocumentStorageFailed } from "@avazal/schema/documents/documents";
import { Config, Context, Effect, Layer } from "effect";
import { Files } from "files-sdk";
import { s3 } from "files-sdk/s3";

export class DocumentContentStore extends Context.Tag(
  "@avazal/documents/ContentStore"
)<
  DocumentContentStore,
  {
    readonly purgeOrganization: (
      organizationId: string,
      limit: number
    ) => Effect.Effect<number, DocumentStorageFailed>;
    readonly put: (
      organizationId: string,
      key: string,
      markdown: string
    ) => Effect.Effect<void, DocumentStorageFailed>;
    readonly get: (key: string) => Effect.Effect<string, DocumentStorageFailed>;
    readonly remove: (key: string) => Effect.Effect<void>;
    readonly revisionKeys: (
      organizationId: string,
      before: Date
    ) => Effect.Effect<readonly string[], DocumentStorageFailed>;
  }
>() {}
export const revisionObjectKey = (revision: {
  readonly documentId: string;
  readonly id: string;
  readonly organizationId: string;
}) =>
  `org/${revision.organizationId}/documents/${revision.documentId}/revisions/${revision.id}/body.enc`;
const REVISION_BODY = /\/revisions\/([^/]+)\/body\.enc$/;
export const revisionIdOfKey = (key: string) =>
  REVISION_BODY.exec(key)?.[1] ?? null;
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
  files: Pick<Files, "upload" | "download" | "delete" | "listAll">
) =>
  Effect.gen(function* () {
    const cipher = yield* Cipher;
    return DocumentContentStore.of({
      purgeOrganization: (organizationId, limit) =>
        Effect.tryPromise({
          try: async (signal) => {
            const keys: string[] = [];
            for await (const file of files.listAll({
              prefix: `org/${organizationId}/documents/`,
              signal,
            })) {
              keys.push(file.key);
              if (keys.length >= limit) {
                break;
              }
            }
            for (const key of keys) {
              await files.delete(key, { signal, retries: 0 });
            }
            return keys.length;
          },
          catch: failed,
        }).pipe(Effect.withSpan("DocumentContentStore.purgeOrganization")),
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
      remove: (key) =>
        Effect.tryPromise({
          try: (signal) => files.delete(key, { signal, retries: 0 }),
          catch: (cause) => cause,
        }).pipe(
          Effect.catchAllCause((cause) =>
            Effect.logWarning("Document content could not be deleted", cause)
          ),
          Effect.withSpan("DocumentContentStore.remove")
        ),
      revisionKeys: (organizationId, before) =>
        Effect.tryPromise({
          try: async (signal) => {
            const keys: string[] = [];
            for await (const file of files.listAll({
              prefix: `org/${organizationId}/documents/`,
              signal,
            })) {
              if (
                revisionIdOfKey(file.key) !== null &&
                (file.lastModified ?? Number.POSITIVE_INFINITY) <
                  before.getTime()
              ) {
                keys.push(file.key);
              }
            }
            return keys;
          },
          catch: (cause) => cause,
        }).pipe(
          Effect.tapErrorCause((cause) =>
            Effect.logWarning("Document content could not be listed", cause)
          ),
          Effect.mapError(failed),
          Effect.withSpan("DocumentContentStore.revisionKeys")
        ),
    });
  });
export const DocumentContentStoreLive = Layer.scoped(
  DocumentContentStore,
  Effect.gen(function* () {
    const bucket = yield* Config.string("DOCUMENTS_BUCKET").pipe(
      Config.orElse(() => attachmentsBucket)
    );
    const options = yield* awsClient("S3");
    const files = yield* Effect.acquireRelease(
      Effect.sync(
        () =>
          new Files({
            adapter: s3({ bucket, ...options }),
            retries: 0,
            timeout: 15_000,
          })
      ),
      (value) => Effect.sync(() => value.raw.destroy())
    );
    return yield* makeDocumentContentStore(files);
  })
);
