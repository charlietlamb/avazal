import type { AttachmentKey } from "@avazal/schema/attachment";
import { Effect, Layer, Option } from "effect";
import { AttachmentMissing } from "../domain/attachment";
import {
  AttachmentStore,
  makeAttachmentStore,
  type ObjectBackend,
} from "./attachment-store";

interface MemoryObject {
  readonly bytes: Uint8Array;
  readonly contentType: string;
}

const memoryBackend = (
  objects: Map<AttachmentKey, MemoryObject>
): ObjectBackend => {
  const found = (key: AttachmentKey) =>
    Option.match(Option.fromNullable(objects.get(key)), {
      onNone: () => Effect.fail(new AttachmentMissing({ key })),
      onSome: Effect.succeed,
    });
  return {
    presignPut: (key, request) =>
      Effect.succeed({
        url: `memory:${key}`,
        headers: { "Content-Type": request.contentType },
      }),
    head: (key) =>
      Effect.sync(() =>
        Option.map(Option.fromNullable(objects.get(key)), (object) => ({
          size: object.bytes.byteLength,
          contentType: object.contentType,
        }))
      ),
    get: (key) => Effect.map(found(key), (object) => object.bytes),
    put: (key, file) =>
      Effect.sync(() => {
        objects.set(key, { bytes: file.bytes, contentType: file.contentType });
      }),
    copy: (from, to) =>
      Effect.flatMap(found(from), (object) =>
        Effect.sync(() => {
          objects.set(to, object);
        })
      ),
    delete: (key) =>
      Effect.sync(() => {
        objects.delete(key);
      }),
  };
};

export const AttachmentStoreMemory = Layer.sync(AttachmentStore, () =>
  makeAttachmentStore(memoryBackend(new Map()))
);
