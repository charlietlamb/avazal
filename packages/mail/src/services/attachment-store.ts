import { Keyring } from "@avazal/crypto/keyring";
import { orgScope } from "@avazal/crypto/scope";
import {
  openBytes,
  type ScopeKeys,
  sealBytes,
} from "@avazal/crypto/scope-keys";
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

export interface SealedObject extends StoredObject {
  readonly sealed: Uint8Array;
}

export interface ObjectBackend {
  readonly delete: (key: AttachmentKey) => Effect.Effect<void>;
  readonly get: (
    key: AttachmentKey
  ) => Effect.Effect<Uint8Array, AttachmentMissing>;
  readonly head: (
    key: AttachmentKey
  ) => Effect.Effect<Option.Option<StoredObject>>;
  readonly put: (
    key: AttachmentKey,
    object: SealedObject
  ) => Effect.Effect<void>;
}

export interface UploadedFile {
  readonly bytes: Uint8Array;
  readonly contentType: string;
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
  readonly upload: (
    actor: Session,
    id: AttachmentId,
    file: UploadedFile
  ) => Effect.Effect<void, AttachmentsOverLimit>;
}

export class AttachmentStore extends Context.Tag(
  "@avazal/mail/AttachmentStore"
)<AttachmentStore, AttachmentStoreShape>() {}

const newAttachmentId = makeBrandedId(AttachmentId, "att");

export const uploadPath = (id: AttachmentId) =>
  `/v1/mail/attachments/${id}/content`;

export const objectAad = (key: AttachmentKey) =>
  `mail_attachments:object:${key}`;

const organizationOf = (key: AttachmentKey) => key.split("/")[1] ?? "";

const byOrganization = <A, E, R>(
  effect: Effect.Effect<A, E, R>,
  actor: Session
) => Effect.annotateLogs(effect, { organizationId: actor.organizationId });

export const makeAttachmentStore = (backend: ObjectBackend) =>
  Effect.map(Keyring, (keyring) => {
    const keysFor = (key: AttachmentKey) =>
      keyring.forScope(orgScope(organizationOf(key))).pipe(Effect.orDie);

    const newKey = (actor: Session) =>
      Effect.map(newAttachmentId, (id) =>
        attachmentKey(actor.organizationId, id)
      );

    const owned = (actor: Session, key: AttachmentKey) =>
      belongsTo(actor.organizationId, key)
        ? Effect.succeed(key)
        : Effect.fail(new ForeignAttachment({ key }));

    const store = (
      key: AttachmentKey,
      bytes: Uint8Array,
      contentType: string
    ) =>
      Effect.flatMap(keysFor(key), (keys: ScopeKeys) =>
        backend.put(key, {
          sealed: sealBytes(keys, objectAad(key), bytes),
          contentType,
          size: bytes.byteLength,
        })
      );

    const get = Effect.fn("AttachmentStore.get")(function* (
      key: AttachmentKey
    ) {
      const keys = yield* keysFor(key);
      const sealed = yield* backend.get(key);
      return openBytes(keys, objectAad(key), sealed);
    });

    const presignUpload = Effect.fn("AttachmentStore.presignUpload")(function* (
      actor: Session,
      request: AttachmentUploadRequest
    ) {
      const tooLarge = overLimit([request]);
      if (Option.isSome(tooLarge)) {
        return yield* tooLarge.value;
      }
      const id = yield* newAttachmentId;
      return {
        attachment: {
          key: attachmentKey(actor.organizationId, id),
          ...request,
        },
        url: uploadPath(id),
        headers: { "Content-Type": request.contentType },
      };
    }, byOrganization);

    const upload = Effect.fn("AttachmentStore.upload")(function* (
      actor: Session,
      id: AttachmentId,
      file: UploadedFile
    ) {
      const tooLarge = overLimit([{ size: file.bytes.byteLength }]);
      if (Option.isSome(tooLarge)) {
        return yield* tooLarge.value;
      }
      yield* store(
        attachmentKey(actor.organizationId, id),
        file.bytes,
        file.contentType
      );
    }, byOrganization);

    const head = Effect.fn("AttachmentStore.head")(function* (
      actor: Session,
      key: AttachmentKey
    ) {
      return yield* backend.head(yield* owned(actor, key));
    }, byOrganization);

    const put = Effect.fn("AttachmentStore.put")(function* (
      actor: Session,
      file: ProviderAttachment
    ) {
      const key = yield* newKey(actor);
      yield* store(key, file.bytes, file.contentType);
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
      const bytes = yield* get(yield* owned(actor, from.key));
      const key = yield* newKey(actor);
      yield* store(key, bytes, from.contentType);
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
      upload,
      head,
      get,
      put,
      copy,
      delete: remove,
    });
  });
