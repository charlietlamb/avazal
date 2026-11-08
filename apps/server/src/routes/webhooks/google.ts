import { CalendarSync } from "@avazal/calendar/services/calendar-sync";
import { NotifyMailbox } from "@avazal/mail/services/sync/notify-mailbox";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect, Option } from "effect";
import { decodeGmailNotification } from "../../adapters/gmail-notification";
import { PushVerifier } from "../../adapters/push-verifier";

export const WebhooksApiLive = HttpApiBuilder.group(
  AvazalApi,
  "webhooks",
  (handlers) =>
    Effect.gen(function* () {
      const verifier = yield* PushVerifier;
      const notify = yield* NotifyMailbox;
      const calendarSync = yield* CalendarSync;

      return handlers
        .handle("gmail", ({ payload, request }) =>
          Effect.gen(function* () {
            yield* verifier.verify(request.headers.authorization);
            const notification = decodeGmailNotification(payload.message.data);
            if (Option.isNone(notification)) {
              return yield* Effect.logWarning("gmail push payload undecodable");
            }
            const notified = yield* notify
              .notify(notification.value)
              .pipe(Effect.orDie);
            yield* Effect.logInfo("gmail push accepted").pipe(
              Effect.annotateLogs({
                messageId: payload.message.messageId ?? "",
                mailboxes: notified,
              })
            );
          }).pipe(Effect.withSpan("Webhooks.gmail"))
        )
        .handle("calendar", ({ headers }) =>
          Effect.gen(function* () {
            const outcome = yield* calendarSync
              .notify({
                channelId: headers["x-goog-channel-id"],
                resourceId: headers["x-goog-resource-id"],
                state: headers["x-goog-resource-state"],
                token: headers["x-goog-channel-token"],
              })
              .pipe(Effect.orDie);
            yield* Effect.logInfo("calendar push").pipe(
              Effect.annotateLogs({ outcome })
            );
          }).pipe(Effect.withSpan("Webhooks.calendar"))
        );
    })
);
