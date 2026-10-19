import { AttachmentStore } from "@avazal/mail/attachment-store";
import {
  type AttachmentId,
  type AttachmentUploadRequest,
  attachmentKey,
} from "@avazal/schema/attachment";
import { CurrentSession } from "@avazal/schema/mail";
import { Effect } from "effect";
import { attachmentsTooLarge, foreignAttachment } from "./attachment-errors";

export const uploadAttachment = ({
  payload,
}: {
  readonly payload: AttachmentUploadRequest;
}) =>
  Effect.gen(function* () {
    const store = yield* AttachmentStore;
    return yield* store.presignUpload(yield* CurrentSession, payload);
  }).pipe(
    Effect.catchTag("AttachmentsOverLimit", attachmentsTooLarge),
    Effect.withSpan("AttachmentsApi.upload")
  );

export const removeAttachment = ({
  path,
}: {
  readonly path: { readonly attachmentId: AttachmentId };
}) =>
  Effect.gen(function* () {
    const store = yield* AttachmentStore;
    const actor = yield* CurrentSession;
    yield* store.delete(
      actor,
      attachmentKey(actor.organizationId, path.attachmentId)
    );
  }).pipe(
    Effect.catchTag("ForeignAttachment", foreignAttachment),
    Effect.withSpan("AttachmentsApi.remove"),
    Effect.annotateLogs({ attachmentId: path.attachmentId })
  );
