import { GmailNotification, NotifyMailbox } from "@avazal/mail/notify-mailbox";
import type { PushEnvelope } from "@avazal/schema/mail";
import type { HttpServerRequest } from "@effect/platform";
import { Effect, Option, Schema } from "effect";
import { PushVerifier } from "./push-verifier";

const decodeNotification = Schema.decodeUnknownOption(
  Schema.parseJson(GmailNotification)
);

interface PushRequest {
  readonly payload: typeof PushEnvelope.Type;
  readonly request: HttpServerRequest.HttpServerRequest;
}

export const gmailPush = ({ payload, request }: PushRequest) =>
  Effect.gen(function* () {
    yield* (yield* PushVerifier).verify(request.headers.authorization);
    const notification = decodeNotification(
      Buffer.from(payload.message.data, "base64").toString()
    );
    if (Option.isNone(notification)) {
      return yield* Effect.logWarning("gmail push payload undecodable");
    }
    const notified = yield* (yield* NotifyMailbox)
      .notify(notification.value)
      .pipe(Effect.orDie);
    yield* Effect.logInfo("gmail push accepted").pipe(
      Effect.annotateLogs({
        messageId: payload.message.messageId ?? "",
        mailboxes: notified,
      })
    );
  }).pipe(Effect.withSpan("Webhooks.gmail"));
