import { makeBrandedId } from "@avazal/ids";
import {
  type Attachment,
  AttachmentId,
  type AttachmentKey,
  type AttachmentUpload,
  type AttachmentUploadRequest,
  attachmentKey,
  belongsTo,
} from "@avazal/schema/attachment";
import type { Session } from "@avazal/schema/mail";
import { Context, Effect, Option } from "effect";
import {
  type AttachmentMissing,
  type AttachmentsOverLimit,
  ForeignAttachment,
  overLimit,
} from "../domain/attachment";
import type { ProviderAttachment } from "../ports/mail-provider";

export interface StoredObject {
  readonly contentType: string;
  readonly size: number;
}

export interface PresignedPut {
  readonly headers: Readonly<Record<string, string>>;
  readonly url: string;
}

export interface ObjectBackend {
  readonly copy: (
    from: AttachmentKey,
    to: AttachmentKey
  ) => Effect.Effect<void, AttachmentMissing>;
  readonly delete: (key: AttachmentKey) => Effect.Effect<void>;
  readonly get: (
    key: AttachmentKey
  ) => Effect.Effect<Uint8Array, AttachmentMissing>;
  readonly head: (
    key: AttachmentKey
  ) => Effect.Effect<Option.Option<StoredObject>>;
  readonly presignPut: (
    key: AttachmentKey,
    request: AttachmentUploadRequest
  ) => Effect.Effect<PresignedPut>;
  readonly put: (
    key: AttachmentKey,
    file: ProviderAttachment
  ) => Effect.Effect<void>;
}

export interface AttachmentStoreShape {
  readonly copy: (
    actor: Session,
    from: Attachment
  ) => Effect.Effect<Attachment, ForeignAttachment | AttachmentMissing>;
  readonly delete: (
    actor: Session,
    key: AttachmentKey
  ) => Effect.Effect<void, ForeignAttachment>;
  readonly get: (
    key: AttachmentKey
  ) => Effect.Effect<Uint8Array, AttachmentMissing>;
  readonly head: (
    actor: Session,
    key: AttachmentKey
  ) => Effect.Effect<Option.Option<StoredObject>, ForeignAttachment>;
  readonly presignUpload: (
    actor: Session,
    request: AttachmentUploadRequest
  ) => Effect.Effect<AttachmentUpload, AttachmentsOverLimit>;
  readonly put: (
    actor: Session,
    file: ProviderAttachment
  ) => Effect.Effect<Attachment>;
}

export class AttachmentStore extends Context.Tag(
  "@avazal/mail/AttachmentStore"
)<AttachmentStore, AttachmentStoreShape>() {}

const newAttachmentId = makeBrandedId(AttachmentId, "att");

const byOrganization = <A, E, R>(
  effect: Effect.Effect<A, E, R>,
  actor: Session
) => Effect.annotateLogs(effect, { organizationId: actor.organizationId });

export const makeAttachmentStore = (backend: ObjectBackend) => {
  const newKey = (actor: Session) =>
    Effect.map(newAttachmentId, (id) =>
      attachmentKey(actor.organizationId, id)
    );

  const owned = (actor: Session, key: AttachmentKey) =>
    belongsTo(actor.organizationId, key)
      ? Effect.succeed(key)
      : Effect.fail(new ForeignAttachment({ key }));

  const presignUpload = Effect.fn("AttachmentStore.presignUpload")(function* (
    actor: Session,
    request: AttachmentUploadRequest
  ) {
    const tooLarge = overLimit([request]);
    if (Option.isSome(tooLarge)) {
      return yield* tooLarge.value;
    }
    const key = yield* newKey(actor);
    const presigned = yield* backend.presignPut(key, request);
    return { attachment: { key, ...request }, ...presigned };
  }, byOrganization);

  const head = Effect.fn("AttachmentStore.head")(function* (
    actor: Session,
    key: AttachmentKey
  ) {
    return yield* backend.head(yield* owned(actor, key));
  }, byOrganization);

  const get = Effect.fn("AttachmentStore.get")((key: AttachmentKey) =>
    backend.get(key)
  );

  const put = Effect.fn("AttachmentStore.put")(function* (
    actor: Session,
    file: ProviderAttachment
  ) {
    const key = yield* newKey(actor);
    yield* backend.put(key, file);
    return {
      key,
      filename: file.filename,
      contentType: file.contentType,
      size: file.bytes.byteLength,
    };
  }, byOrganization);

  const copy = Effect.fn("AttachmentStore.copy")(function* (
    actor: Session,
    from: Attachment
  ) {
    const key = yield* newKey(actor);
    yield* backend.copy(yield* owned(actor, from.key), key);
    return { ...from, key };
  }, byOrganization);

  const remove = Effect.fn("AttachmentStore.delete")(function* (
    actor: Session,
    key: AttachmentKey
  ) {
    yield* backend.delete(yield* owned(actor, key));
  }, byOrganization);

  return AttachmentStore.of({
    presignUpload,
    head,
    get,
    put,
    copy,
    delete: remove,
  });
};
