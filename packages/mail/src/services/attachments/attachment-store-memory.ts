import type { AttachmentKey } from "@avazal/schema/mail/content/attachment";
import { Effect, Layer, Option } from "effect";
import { AttachmentMissing } from "../../domain/attachment";
import { sealedStorage } from "../../repositories/sealing/sealed-objects";
import {
  AttachmentStore,
  makeAttachmentStore,
  type ObjectBackend,
  type ObjectBody,
} from "./attachment-store";

const memoryBackend = (
  objects: Map<AttachmentKey, ObjectBody>
): ObjectBackend => {
  const found = (key: AttachmentKey) =>
    Option.match(Option.fromNullable(objects.get(key)), {
      onNone: () => Effect.fail(new AttachmentMissing({ key })),
      onSome: Effect.succeed,
    });
  return {
    deletePrefix: (prefix, limit) =>
      Effect.sync(() => {
        const keys = [...objects.keys()]
          .filter((key) => key.startsWith(prefix))
          .slice(0, limit);
        for (const key of keys) {
          objects.delete(key);
        }
        return keys.length;
      }),
    head: (key) =>
      Effect.sync(() =>
        Option.map(Option.fromNullable(objects.get(key)), (object) => ({
          size: object.size,
          contentType: object.contentType,
        }))
      ),
    get: (key) => Effect.map(found(key), (object) => object.bytes),
    put: (key, object) =>
      Effect.sync(() => {
        objects.set(key, object);
      }),
    delete: (key) =>
      Effect.sync(() => {
        objects.delete(key);
      }),
  };
};

export const AttachmentStoreMemory = Layer.effect(
  AttachmentStore,
  Effect.suspend(() =>
    Effect.map(sealedStorage(memoryBackend(new Map())), makeAttachmentStore)
  )
);
