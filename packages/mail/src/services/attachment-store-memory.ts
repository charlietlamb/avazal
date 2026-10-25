import type { AttachmentKey } from "@avazal/schema/attachment";
import { Effect, Layer, Option } from "effect";
import { AttachmentMissing } from "../domain/attachment";
import {
  AttachmentStore,
  makeAttachmentStore,
  type ObjectBackend,
  type SealedObject,
} from "./attachment-store";

const memoryBackend = (
  objects: Map<AttachmentKey, SealedObject>
): ObjectBackend => {
  const found = (key: AttachmentKey) =>
    Option.match(Option.fromNullable(objects.get(key)), {
      onNone: () => Effect.fail(new AttachmentMissing({ key })),
      onSome: Effect.succeed,
    });
  return {
    head: (key) =>
      Effect.sync(() =>
        Option.map(Option.fromNullable(objects.get(key)), (object) => ({
          size: object.size,
          contentType: object.contentType,
        }))
      ),
    get: (key) => Effect.map(found(key), (object) => object.sealed),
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
  Effect.suspend(() => makeAttachmentStore(memoryBackend(new Map())))
);
