import { overLimit } from "@avazal/mail/domain/attachment";
import { AttachmentStore } from "@avazal/mail/services/attachments/attachment-store";
import { ReceivedAttachments } from "@avazal/mail/services/attachments/received-attachments";
import {
  AttachmentId,
  type AttachmentKey,
} from "@avazal/schema/mail/content/attachment";
import { CurrentMember } from "@avazal/schema/principal";
import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder, HttpApiError } from "@effect/platform";
import { Effect, Layer, Option } from "effect";
import {
  attachmentsTooLarge,
  gmailFailures,
} from "../../routes/mail/provider-errors";
import { makeFeatureGate } from "../../workspace-features/feature-gate";
import { WorkspaceFeaturesLive } from "../../workspace-features/workspace-features";
import { delegate } from "../delegate";

const attachmentIdOf = (key: AttachmentKey) =>
  AttachmentId.make(`att_${key.split("/att_")[1] ?? ""}`);

export const PublicAttachmentsLive = HttpApiBuilder.group(
  PublicApi,
  "attachments",
  (handlers) =>
    Effect.gen(function* () {
      const gated = yield* makeFeatureGate("gmail");
      const store = yield* AttachmentStore;
      const received = yield* ReceivedAttachments;
      return handlers
        .handle("upload", ({ payload: { data, ...file } }) =>
          gated(
            Effect.gen(function* () {
              const tooLarge = overLimit([{ size: data.byteLength }]);
              if (Option.isSome(tooLarge)) {
                return yield* attachmentsTooLarge(tooLarge.value);
              }
              return yield* store.put(yield* CurrentMember, {
                ...file,
                bytes: data,
              });
            })
          ).pipe(Effect.withSpan("PublicAttachments.upload"))
        )
        .handle("get", ({ payload }) =>
          gated(
            Effect.gen(function* () {
              const found = yield* received.download(
                yield* CurrentMember,
                payload.messageId,
                payload.index
              );
              if (Option.isNone(found)) {
                return yield* new HttpApiError.NotFound();
              }
              const { bytes, contentType } = found.value;
              return { contentType, size: bytes.byteLength, data: bytes };
            })
          ).pipe(
            Effect.catchTags(gmailFailures),
            Effect.withSpan("PublicAttachments.get"),
            Effect.annotateLogs(payload)
          )
        )
        .handle("delete", ({ payload }) =>
          delegate((api) =>
            api.attachments.remove({
              path: { attachmentId: attachmentIdOf(payload.key) },
            })
          )
        );
    })
).pipe(Layer.provide(WorkspaceFeaturesLive));
