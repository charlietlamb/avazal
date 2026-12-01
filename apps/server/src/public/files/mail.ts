import { overLimit } from "@avazal/mail/domain/attachment";
import { AttachmentStore } from "@avazal/mail/services/attachments/attachment-store";
import { ReceivedAttachments } from "@avazal/mail/services/attachments/received-attachments";
import {
  type Attachment,
  AttachmentId,
  type AttachmentKey,
} from "@avazal/schema/mail/content/attachment";
import { CurrentMember } from "@avazal/schema/principal";
import type {
  PublicFile,
  PublicFileContent,
} from "@avazal/schema/public/files";
import { HttpApiError } from "@effect/platform";
import { Effect, Option } from "effect";
import {
  attachmentsTooLarge,
  gmailFailures,
} from "../../routes/mail/provider-errors";
import { makeFeatureGate } from "../../workspace-features/feature-gate";
import { delegate } from "../delegate";
import { expectPrefix, unsupported } from "../target";

const RECEIVED = /^(mmsg_[^#]+)#(\d+)$/;
const TAKES =
  "<email id>#<index> for a received attachment or att_… for an upload";

const withoutFile = {
  conversation: null,
  message: null,
  sharedBy: null,
  sharedAt: null,
} as const;

const attachmentIdOf = (key: AttachmentKey) =>
  AttachmentId.make(`att_${key.split("/att_")[1] ?? ""}`);

const uploaded = (attachment: Attachment): PublicFile => ({
  ...withoutFile,
  id: attachmentIdOf(attachment.key),
  url: null,
  source: "gmail",
  name: attachment.filename,
  contentType: attachment.contentType,
  size: attachment.size,
});

export const makeMailFiles = Effect.gen(function* () {
  const gated = yield* makeFeatureGate("gmail");
  const store = yield* AttachmentStore;
  const received = yield* ReceivedAttachments;

  const download = (id: string, message: string, index: number) =>
    gated(
      Effect.gen(function* () {
        const found = yield* received.download(
          yield* CurrentMember,
          message,
          index
        );
        if (Option.isNone(found)) {
          return yield* new HttpApiError.NotFound();
        }
        const { bytes, contentType, filename } = found.value;
        return {
          ...withoutFile,
          id,
          url: null,
          source: "gmail",
          name: filename,
          contentType,
          size: bytes.byteLength,
          message,
          data: bytes,
        } satisfies PublicFileContent;
      })
    ).pipe(Effect.catchTags(gmailFailures));

  return {
    get: (id: string) =>
      Effect.gen(function* () {
        yield* expectPrefix(id, ["mmsg", "att"], TAKES);
        const match = RECEIVED.exec(id);
        if (match?.[1] === undefined || match[2] === undefined) {
          return yield* unsupported(
            `${id} isn't supported here. Uploads can't be read back; this takes ${TAKES}.`
          );
        }
        return yield* download(id, match[1], Number(match[2]));
      }),
    create: ({
      data,
      ...file
    }: {
      readonly data: Uint8Array;
      readonly filename: string;
      readonly contentType: string;
    }) =>
      gated(
        Effect.gen(function* () {
          const tooLarge = overLimit([{ size: data.byteLength }]);
          if (Option.isSome(tooLarge)) {
            return yield* attachmentsTooLarge(tooLarge.value);
          }
          return uploaded(
            yield* store.put(yield* CurrentMember, { ...file, bytes: data })
          );
        })
      ),
    delete: (id: string) =>
      Effect.flatMap(expectPrefix(id, ["att"], "an upload id att_…"), () =>
        delegate((api) =>
          api.attachments.remove({
            path: {
              attachmentId: AttachmentId.make(`att_${id.slice("att_".length)}`),
            },
          })
        )
      ),
  };
});
