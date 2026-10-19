import { expect } from "bun:test";
import { AttachmentKey } from "@avazal/schema/attachment";
import { it } from "@avazal/testing/effect-test";
import { Effect, Option } from "effect";
import { AttachmentStore } from "../src/services/attachment-store";
import { TestAttachmentStore } from "../src/services/test-attachment-store";

const OWNER = { organizationId: "org_s3", userId: "usr_1" };
const STRANGER = { organizationId: "org_other", userId: "usr_2" };
const BYTES = new TextEncoder().encode("quarterly numbers, attached");

const upload = (url: string, headers: Readonly<Record<string, string>>) =>
  Effect.promise(async () => {
    const response = await fetch(url, { method: "PUT", headers, body: BYTES });
    return response.status;
  });

const flipped = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.flip(effect).pipe(Effect.map((error): unknown => ({ ...error })));

it.live(TestAttachmentStore)("AttachmentStore on LocalStack S3", (it) => {
  it.effect(
    "a presigned PUT stores the bytes under the organization prefix, and copy and delete follow",
    () =>
      Effect.gen(function* () {
        const store = yield* AttachmentStore;
        const presigned = yield* store.presignUpload(OWNER, {
          filename: "numbers.txt",
          contentType: "text/plain",
          size: BYTES.byteLength,
        });
        const status = yield* upload(presigned.url, presigned.headers);
        const { key } = presigned.attachment;
        const head = yield* store.head(OWNER, key);
        const bytes = yield* store.get(key);
        const copied = yield* store.copy(OWNER, presigned.attachment);
        const copiedBytes = yield* store.get(copied.key);
        yield* store.delete(OWNER, key);
        const afterDelete = yield* store.head(OWNER, key);

        expect(status).toBe(200);
        expect(key.startsWith("org/org_s3/att_")).toBe(true);
        expect(presigned.headers).toEqual({ "Content-Type": "text/plain" });
        expect(head).toEqual(
          Option.some({ size: BYTES.byteLength, contentType: "text/plain" })
        );
        expect(new TextDecoder().decode(bytes)).toBe(
          "quarterly numbers, attached"
        );
        expect(copied.key === key).toBe(false);
        expect(new TextDecoder().decode(copiedBytes)).toBe(
          "quarterly numbers, attached"
        );
        expect(afterDelete).toEqual(Option.none());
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
});
