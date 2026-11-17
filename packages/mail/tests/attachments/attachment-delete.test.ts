import { expect } from "bun:test";
import { CryptoMemoryLive } from "@avazal/crypto/layers";
import {
  AttachmentId,
  attachmentKey,
} from "@avazal/schema/mail/content/attachment";
import { it } from "@avazal/testing/effect-test";
import { Effect, Layer, Option, Schema } from "effect";
import {
  AttachmentStore,
  makeAttachmentStore,
} from "../../src/services/attachments/attachment-store";
import { AttachmentStoreMemory } from "../../src/services/attachments/attachment-store-memory";

const OWNER = { organizationId: "org_1", userId: "usr_1" };
const COLLEAGUE = { ...OWNER, userId: "usr_2" };
const STRANGER = { ...OWNER, organizationId: "org_2" };
const FILE = {
  filename: "draft.txt",
  contentType: "text/plain",
  bytes: new TextEncoder().encode("private draft"),
};

it.live(AttachmentStoreMemory.pipe(Layer.provide(CryptoMemoryLive)))(
  "attachment deletion",
  (it) => {
    it.effect(
      "only the owner can delete, including after a colleague copies",
      () =>
        Effect.gen(function* () {
          const store = yield* AttachmentStore;
          const attachment = yield* store.put(OWNER, FILE);
          const key = attachment.key;
          expect(
            yield* Effect.flip(store.delete(COLLEAGUE, key))
          ).toMatchObject({ _tag: "ForeignAttachment", key });
          expect(yield* Effect.flip(store.delete(STRANGER, key))).toMatchObject(
            { _tag: "ForeignAttachment", key }
          );
          expect(yield* store.get(key)).toEqual(FILE.bytes);
          const copy = yield* store.copy(COLLEAGUE, attachment);
          expect(
            Option.getOrThrow(yield* store.head(COLLEAGUE, copy.key)).owner
          ).toBe(COLLEAGUE.userId);
          yield* store.delete(COLLEAGUE, copy.key);
          yield* store.delete(OWNER, key);
          expect(yield* store.head(OWNER, key)).toEqual(Option.none());
          yield* store.delete(COLLEAGUE, key);
        })
    );

    it.effect("records the uploader as owner", () =>
      Effect.gen(function* () {
        const store = yield* AttachmentStore;
        const upload = yield* store.presignUpload(OWNER, {
          filename: FILE.filename,
          contentType: FILE.contentType,
          size: FILE.bytes.byteLength,
        });
        const id = Schema.decodeUnknownSync(AttachmentId)(
          upload.attachment.key.split("/").at(-1) ?? ""
        );
        const grant =
          new URL(upload.url, "http://test.local").searchParams.get("grant") ??
          "";
        yield* store.upload(OWNER, id, grant, FILE);
        expect(
          Option.getOrThrow(yield* store.head(OWNER, upload.attachment.key))
            .owner
        ).toBe(OWNER.userId);
        expect(
          yield* Effect.flip(store.delete(COLLEAGUE, upload.attachment.key))
        ).toMatchObject({ _tag: "ForeignAttachment" });
        yield* store.delete(OWNER, upload.attachment.key);
      })
    );

    it.effect(
      "refuses legacy objects without an owner and never deletes them",
      () =>
        Effect.gen(function* () {
          let deleted = false;
          const store = makeAttachmentStore({
            objects: {
              head: () =>
                Effect.succeedSome({
                  contentType: FILE.contentType,
                  size: FILE.bytes.byteLength,
                }),
              get: () => Effect.succeed(FILE.bytes),
              put: () => Effect.void,
              delete: () =>
                Effect.sync(() => {
                  deleted = true;
                }),
            },
            grants: {
              holder: () => Effect.succeedNone,
              issue: () => Effect.succeed(""),
            },
          });
          const key = attachmentKey(
            OWNER.organizationId,
            AttachmentId.make("att_legacy")
          );
          expect(yield* Effect.flip(store.delete(OWNER, key))).toMatchObject({
            _tag: "ForeignAttachment",
            key,
          });
          expect(deleted).toBe(false);
        })
    );
  }
);
