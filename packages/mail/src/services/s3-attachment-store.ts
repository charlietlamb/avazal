import type {
  AttachmentKey,
  AttachmentUploadRequest,
} from "@avazal/schema/attachment";
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  NoSuchKey,
  NotFound,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { Config, Duration, Effect, Layer, Option } from "effect";
import { AttachmentMissing } from "../domain/attachment";
import type { ProviderAttachment } from "../ports/mail-provider";
import {
  AttachmentStore,
  makeAttachmentStore,
  type ObjectBackend,
} from "./attachment-store";

const UPLOAD_TTL = Duration.minutes(15);

const AttachmentsConfig = Config.all({
  bucket: Config.string("ATTACHMENTS_BUCKET").pipe(
    Config.withDefault("mail-attachments")
  ),
  region: Config.string("AWS_REGION").pipe(Config.withDefault("us-east-2")),
  endpoint: Config.option(Config.string("AWS_ENDPOINT_URL_S3")),
});

const isMissing = (error: unknown) =>
  error instanceof NoSuchKey || error instanceof NotFound;

const s3 = <A>(run: () => Promise<A>) =>
  Effect.tryPromise({ try: run, catch: (cause) => cause });

const missingAs = (key: AttachmentKey) => (cause: unknown) =>
  isMissing(cause)
    ? Effect.fail(new AttachmentMissing({ key }))
    : Effect.die(cause);

const s3Backend = (client: S3Client, bucket: string): ObjectBackend => ({
  presignPut: (key: AttachmentKey, request: AttachmentUploadRequest) =>
    s3(() =>
      getSignedUrl(
        client,
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          ContentType: request.contentType,
          ContentLength: request.size,
        }),
        {
          expiresIn: Duration.toSeconds(UPLOAD_TTL),
          signableHeaders: new Set(["content-type", "content-length"]),
        }
      )
    ).pipe(
      Effect.map((url) => ({
        url,
        headers: { "Content-Type": request.contentType },
      })),
      Effect.orDie
    ),
  head: (key) =>
    s3(() =>
      client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }))
    ).pipe(
      Effect.map((found) =>
        Option.some({
          size: found.ContentLength ?? 0,
          contentType: found.ContentType ?? "application/octet-stream",
        })
      ),
      Effect.catchAll((cause) =>
        isMissing(cause) ? Effect.succeedNone : Effect.die(cause)
      )
    ),
  get: (key) =>
    s3(async () => {
      const found = await client.send(
        new GetObjectCommand({ Bucket: bucket, Key: key })
      );
      return (await found.Body?.transformToByteArray()) ?? new Uint8Array();
    }).pipe(Effect.catchAll(missingAs(key))),
  put: (key, file: ProviderAttachment) =>
    s3(() =>
      client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: file.bytes,
          ContentType: file.contentType,
        })
      )
    ).pipe(Effect.asVoid, Effect.orDie),
  copy: (from, to) =>
    s3(() =>
      client.send(
        new CopyObjectCommand({
          Bucket: bucket,
          Key: to,
          CopySource: `${bucket}/${from}`,
        })
      )
    ).pipe(Effect.asVoid, Effect.catchAll(missingAs(from))),
  delete: (key) =>
    s3(() =>
      client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }))
    ).pipe(Effect.asVoid, Effect.orDie),
});

export const s3AttachmentStore = (client: S3Client, bucket: string) =>
  makeAttachmentStore(s3Backend(client, bucket));

export const AttachmentStoreLive = Layer.scoped(
  AttachmentStore,
  Effect.gen(function* () {
    const config = yield* AttachmentsConfig;
    const client = yield* Effect.acquireRelease(
      Effect.sync(
        () =>
          new S3Client({
            region: config.region,
            ...Option.match(config.endpoint, {
              onNone: () => ({}),
              onSome: (endpoint) => ({ endpoint, forcePathStyle: true }),
            }),
          })
      ),
      (created) => Effect.sync(() => created.destroy())
    );
    return s3AttachmentStore(client, config.bucket);
  })
);
