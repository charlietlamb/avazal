import { AttachmentStore } from "@avazal/mail/attachment-store";
import { ReceivedAttachments } from "@avazal/mail/received-attachments";
import {
  type AttachmentId,
  type AttachmentUploadRequest,
  attachmentKey,
} from "@avazal/schema/attachment";
import { CurrentSession } from "@avazal/schema/principal";
import {
  HttpApiError,
  HttpServerRequest,
  HttpServerResponse,
} from "@effect/platform";
import { Effect, Option } from "effect";
import { attachmentsTooLarge, foreignAttachment } from "./attachment-errors";
import {
  gmailRateLimited,
  gmailRevoked,
  gmailUnreachable,
} from "./send-errors";

const UNSAFE_FILENAME = /["\\\r\n]/g;
const NON_ASCII = /[^\x20-\x7e]/g;

const contentDisposition = (filename: string) =>
  `attachment; filename="${filename.replace(UNSAFE_FILENAME, "_").replace(NON_ASCII, "_")}"; filename*=UTF-8''${encodeURIComponent(filename).replaceAll("'", "%27")}`;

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

const OCTET_STREAM = "application/octet-stream";

export const uploadAttachmentContent = ({
  path,
  urlParams,
}: {
  readonly path: { readonly attachmentId: AttachmentId };
  readonly urlParams: { readonly grant: string };
}) =>
  Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const body = yield* request.arrayBuffer.pipe(Effect.orDie);
    yield* (yield* AttachmentStore).upload(
      yield* CurrentSession,
      path.attachmentId,
      urlParams.grant,
      {
        bytes: new Uint8Array(body),
        contentType: request.headers["content-type"] ?? OCTET_STREAM,
      }
    );
  }).pipe(
    Effect.catchTag("AttachmentsOverLimit", attachmentsTooLarge),
    Effect.catchTag("UploadRefused", (refused) =>
      Effect.logWarning("attachment upload refused").pipe(
        Effect.annotateLogs({ reason: refused.reason }),
        Effect.zipRight(Effect.fail(new HttpApiError.Forbidden()))
      )
    ),
    Effect.withSpan("AttachmentsApi.content"),
    Effect.annotateLogs({ attachmentId: path.attachmentId })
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

export const downloadAttachment = ({
  path,
}: {
  readonly path: { readonly messageId: string; readonly index: number };
}) =>
  Effect.gen(function* () {
    const found = yield* (yield* ReceivedAttachments).download(
      yield* CurrentSession,
      path.messageId,
      path.index
    );
    if (Option.isNone(found)) {
      return yield* new HttpApiError.NotFound();
    }
    const { bytes, contentType, filename } = found.value;
    return HttpServerResponse.uint8Array(bytes, {
      contentType,
      headers: {
        "cache-control": "private, max-age=300",
        "content-disposition": contentDisposition(filename),
        "content-security-policy": "sandbox",
        "x-content-type-options": "nosniff",
      },
    });
  }).pipe(
    Effect.catchTags({
      AuthRevoked: gmailRevoked,
      RateLimited: gmailRateLimited,
      Transient: gmailUnreachable,
      ProviderUnavailable: gmailUnreachable,
    }),
    Effect.withSpan("AttachmentsApi.download"),
    Effect.annotateLogs({ messageId: path.messageId, index: path.index })
  );
