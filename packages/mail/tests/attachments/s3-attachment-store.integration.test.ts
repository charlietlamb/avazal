import { expect } from "bun:test";
import { CryptoMemoryLive } from "@avazal/crypto/layers";
import {
  AttachmentId,
  AttachmentKey,
  type AttachmentKey as Key,
} from "@avazal/schema/mail/content/attachment";
import { it } from "@avazal/testing/effect-test";
import { GetObjectCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";
import { Effect, Layer, Option, Schema } from "effect";
import { AttachmentStore } from "../../src/services/attachments/attachment-store";
import {
  TestAttachmentBucket,
  TestAttachmentStore,
} from "../../src/services/attachments/test-attachment-store";

const toAttachmentId = Schema.decodeUnknownSync(AttachmentId);
const OWNER = { organizationId: "org_s3", userId: "usr_1" };
const COLLEAGUE = { organizationId: "org_s3", userId: "usr_3" };
const STRANGER = { organizationId: "org_other", userId: "usr_2" };
const CANARY = "quarterly numbers canary7741, attached";
const BYTES = new TextEncoder().encode(CANARY);

const flipped = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.flip(effect).pipe(Effect.map((error): unknown => ({ ...error })));

const presigned = (size: number) =>
  Effect.gen(function* () {
    const store = yield* AttachmentStore;
    const upload = yield* store.presignUpload(OWNER, {
      filename: "numbers.txt",
      contentType: "text/plain",
      size,
    });
    const { key } = upload.attachment;
    const url = new URL(upload.url, "http://avazal.test");
    return {
      upload,
      id: toAttachmentId(key.slice(key.lastIndexOf("/") + 1)),
      path: url.pathname,
      grant: url.searchParams.get("grant") ?? "",
    };
  });

const storedObject = (key: Key) =>
  Effect.gen(function* () {
    const { client, bucket } = yield* TestAttachmentBucket;
    return yield* Effect.promise(async () => {
      const found = await client.send(
        new GetObjectCommand({ Bucket: bucket, Key: key })
      );
      return Buffer.from((await found.Body?.transformToByteArray()) ?? []);
    });
  });

const everyObject = Effect.gen(function* () {
  const { client, bucket } = yield* TestAttachmentBucket;
  const listed = yield* Effect.promise(() =>
    client.send(new ListObjectsV2Command({ Bucket: bucket }))
  );
  return yield* Effect.forEach(listed.Contents ?? [], ({ Key }) =>
    storedObject(AttachmentKey.make(Key ?? ""))
  );
});

it.live(TestAttachmentStore.pipe(Layer.provide(CryptoMemoryLive)))(
  "AttachmentStore on LocalStack S3",
  (it) => {
    it.effect(
      "an upload through the server stores sealed bytes under the organization prefix, and copy and delete follow",
      () =>
        Effect.gen(function* () {
          const store = yield* AttachmentStore;
          const { upload, id, path, grant } = yield* presigned(
            BYTES.byteLength
          );
          const { key } = upload.attachment;
          yield* store.upload(OWNER, id, grant, {
            bytes: BYTES,
            contentType: "text/plain",
          });
          const head = yield* store.head(OWNER, key);
          const bytes = yield* store.get(key);
          const copied = yield* store.copy(OWNER, upload.attachment);
          const copiedBytes = yield* store.get(copied.key);
          const atRest = yield* everyObject;
          expect(yield* flipped(store.delete(COLLEAGUE, key))).toEqual({
            _tag: "ForeignAttachment",
            key,
          });
          expect(yield* store.get(key)).toEqual(BYTES);
          yield* store.delete(OWNER, key);
          const afterDelete = yield* store.head(OWNER, key);

          expect(path).toBe(`/v1/mail/attachments/${id}/content`);
          expect(grant.length).toBeGreaterThan(0);
          expect(key.startsWith("org/org_s3/att_")).toBe(true);
          expect(upload.headers).toEqual({ "Content-Type": "text/plain" });
          expect(head).toEqual(
            Option.some({
              size: BYTES.byteLength,
              contentType: "text/plain",
              owner: OWNER.userId,
            })
          );
          expect(new TextDecoder().decode(bytes)).toBe(CANARY);
          expect(copied.key === key).toBe(false);
          expect(new TextDecoder().decode(copiedBytes)).toBe(CANARY);
          expect(atRest).toHaveLength(2);
          for (const object of atRest) {
            expect(object.includes("canary7741")).toBe(false);
            expect(object.byteLength).toBeGreaterThan(BYTES.byteLength);
          }
          expect(afterDelete).toEqual(Option.none());
        })
    );

    it.effect(
      "accepts an upload only from the user it was issued to and only once",
      () =>
        Effect.gen(function* () {
          const store = yield* AttachmentStore;
          const mine = yield* presigned(BYTES.byteLength);
          const other = yield* presigned(BYTES.byteLength);
          const file = { bytes: BYTES, contentType: "text/plain" };
          const replacement = {
            bytes: new TextEncoder().encode("overwritten"),
            contentType: "text/plain",
          };
          const key = mine.upload.attachment.key;

          const colleague = yield* flipped(
            store.upload(COLLEAGUE, mine.id, mine.grant, replacement)
          );
          const borrowed = yield* flipped(
            store.upload(OWNER, mine.id, other.grant, replacement)
          );
          const forged = yield* flipped(
            store.upload(OWNER, mine.id, "bm90LWEtZ3JhbnQ", replacement)
          );
          yield* store.upload(OWNER, mine.id, mine.grant, file);
          const again = yield* flipped(
            store.upload(OWNER, mine.id, mine.grant, replacement)
          );

          expect([colleague, borrowed, forged, again]).toEqual([
            { _tag: "UploadRefused", key, reason: "grant" },
            { _tag: "UploadRefused", key, reason: "grant" },
            { _tag: "UploadRefused", key, reason: "grant" },
            { _tag: "UploadRefused", key, reason: "uploaded" },
          ]);
          expect(new TextDecoder().decode(yield* store.get(key))).toBe(CANARY);
        })
    );

    it.effect("refuses an upload over the 25 MB limit", () =>
      Effect.gen(function* () {
        const store = yield* AttachmentStore;
        const large = yield* presigned(1024);

        expect(
          yield* flipped(
            store.upload(OWNER, large.id, large.grant, {
              bytes: new Uint8Array(31 * 1024 * 1024),
              contentType: "video/quicktime",
            })
          )
        ).toEqual({
          _tag: "AttachmentsOverLimit",
          size: 44_481_702,
          limit: 26_214_400,
        });
      })
    );

    it.effect("rejects keys outside the caller's organization", () =>
      Effect.gen(function* () {
        const store = yield* AttachmentStore;
        const theirs = yield* store.put(STRANGER, {
          filename: "theirs.pdf",
          contentType: "application/pdf",
          bytes: BYTES,
        });

        expect(yield* flipped(store.head(OWNER, theirs.key))).toEqual({
          _tag: "ForeignAttachment",
          key: theirs.key,
        });
        expect(yield* flipped(store.delete(OWNER, theirs.key))).toEqual({
          _tag: "ForeignAttachment",
          key: theirs.key,
        });
        expect(yield* flipped(store.copy(OWNER, theirs))).toEqual({
          _tag: "ForeignAttachment",
          key: theirs.key,
        });
      })
    );

    it.effect("a missing key reads as missing", () =>
      Effect.gen(function* () {
        const store = yield* AttachmentStore;
        const key = AttachmentKey.make("org/org_s3/att_nothing");

        expect(yield* store.head(OWNER, key)).toEqual(Option.none());
        expect(yield* flipped(store.get(key))).toEqual({
          _tag: "AttachmentMissing",
          key,
        });
      })
    );

    it.effect("refuses to presign a file over the 25 MB limit", () =>
      Effect.gen(function* () {
        const store = yield* AttachmentStore;

        expect(
          yield* flipped(
            store.presignUpload(OWNER, {
              filename: "video.mov",
              contentType: "video/quicktime",
              size: 31 * 1024 * 1024,
            })
          )
        ).toEqual({
          _tag: "AttachmentsOverLimit",
          size: 44_481_702,
          limit: 26_214_400,
        });
      })
    );
  }
);
