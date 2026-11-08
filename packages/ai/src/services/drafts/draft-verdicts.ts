import {
  draftOfEmail,
  SendVerdicts,
} from "@avazal/deliverability/services/sending/send-verdicts";
import type { SendVerdict } from "@avazal/schema/mail/sending/deliverability";
import type { VerdictRequest } from "@avazal/schema/mail/sending/sending-health";
import type { Session } from "@avazal/schema/principal";
import { Context, Effect, Layer } from "effect";
import { Compose } from "../compose/compose";
import { ReplySender } from "../compose/send-reply";

type ErrorOf<
  F extends (...args: never[]) => Effect.Effect<unknown, unknown, unknown>,
> = Effect.Effect.Error<ReturnType<F>>;

export type ComposePreviewError = ErrorOf<(typeof Compose.Service)["preview"]>;
export type ReplyPreviewError = ErrorOf<
  (typeof ReplySender.Service)["preview"]
>;

export interface DraftVerdictsShape {
  readonly verdictFor: (
    member: Session,
    request: VerdictRequest
  ) => Effect.Effect<SendVerdict, ComposePreviewError | ReplyPreviewError>;
}

export class DraftVerdicts extends Context.Tag("@avazal/ai/DraftVerdicts")<
  DraftVerdicts,
  DraftVerdictsShape
>() {}

export const DraftVerdictsLive = Layer.effect(
  DraftVerdicts,
  Effect.gen(function* () {
    const verdicts = yield* SendVerdicts;
    const compose = yield* Compose;
    const replies = yield* ReplySender;

    const verdictFor = (member: Session, request: VerdictRequest) =>
      Effect.gen(function* () {
        const preview = yield* request._tag === "compose"
          ? compose.preview(member, request.composeId)
          : replies.preview(member, request.threadId, request.reply);
        return yield* verdicts.review(
          member,
          preview.accountId,
          {
            ...draftOfEmail(preview.email),
            takenSlots: "takenSlots" in preview ? preview.takenSlots : [],
          },
          request._tag === "compose" ? request.timeZone : request.reply.timeZone
        );
      }).pipe(
        Effect.withSpan("DraftVerdicts.verdictFor"),
        Effect.annotateLogs({ source: request._tag })
      );

    return DraftVerdicts.of({ verdictFor });
  })
);
