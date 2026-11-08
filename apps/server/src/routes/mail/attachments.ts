import { AttachmentStore } from "@avazal/mail/services/attachments/attachment-store";
import { ReceivedAttachments } from "@avazal/mail/services/attachments/received-attachments";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { attachmentKey } from "@avazal/schema/mail/content/attachment";
import { CurrentMember } from "@avazal/schema/principal";
import {
  HttpApiBuilder,
  HttpApiError,
  HttpServerRequest,
  HttpServerResponse,
} from "@effect/platform";
import { Effect, Option } from "effect";
import { notFound } from "../../http/api-errors";
import {
  contentDisposition,
  SANDBOXED_FILE_HEADERS,
} from "../../http/content-disposition";
import { attachmentsTooLarge, gmailFailures } from "./provider-errors";

const OCTET_STREAM = "application/octet-stream";

export const AttachmentsApiLive = HttpApiBuilder.group(
  AvazalApi,
  "attachments",
  (handlers) =>
    Effect.gen(function* () {
      const store = yield* AttachmentStore;
      const received = yield* ReceivedAttachments;

      return handlers
        .handle("upload", ({ payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            store.presignUpload(member, payload)
          ).pipe(
            Effect.catchTag("AttachmentsOverLimit", attachmentsTooLarge),
            Effect.withSpan("AttachmentsApi.upload")
          )
        )
        .handle("content", ({ path, urlParams }) =>
          Effect.gen(function* () {
            const request = yield* HttpServerRequest.HttpServerRequest;
            const body = yield* request.arrayBuffer.pipe(Effect.orDie);
            yield* store.upload(
              yield* CurrentMember,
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
          )
        )
        .handle("remove", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            store.delete(
              member,
              attachmentKey(member.organizationId, path.attachmentId)
            )
          ).pipe(
            Effect.catchTag("ForeignAttachment", notFound),
            Effect.withSpan("AttachmentsApi.remove"),
            Effect.annotateLogs({ attachmentId: path.attachmentId })
          )
        )
        .handle("download", ({ path }) =>
          Effect.gen(function* () {
            const found = yield* received.download(
              yield* CurrentMember,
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
                "content-disposition": contentDisposition(
                  "attachment",
                  filename
                ),
                ...SANDBOXED_FILE_HEADERS,
              },
            });
          }).pipe(
            Effect.catchTags(gmailFailures),
            Effect.withSpan("AttachmentsApi.download"),
            Effect.annotateLogs({
              messageId: path.messageId,
              index: path.index,
            })
          )
        );
    })
);
