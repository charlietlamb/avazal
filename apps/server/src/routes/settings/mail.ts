import { MailSettings } from "@avazal/ai/services/mail-settings";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder, HttpApiError } from "@effect/platform";
import { Effect } from "effect";

export const MailSettingsApiLive = HttpApiBuilder.group(
  AvazalApi,
  "mailSettings",
  (handlers) =>
    Effect.gen(function* () {
      const settings = yield* MailSettings;

      return handlers
        .handle("mailboxes", () =>
          Effect.flatMap(CurrentMember, settings.mailboxes).pipe(
            Effect.withSpan("MailSettingsApi.mailboxes")
          )
        )
        .handle("senders", () =>
          Effect.flatMap(CurrentMember, settings.senders).pipe(
            Effect.withSpan("MailSettingsApi.senders")
          )
        )
        .handle("requestPermission", ({ payload }) =>
          Effect.gen(function* () {
            const requested = yield* settings.requestPermission(
              yield* CurrentMember,
              payload.accountId
            );
            if (!requested) {
              return yield* new HttpApiError.NotFound();
            }
          }).pipe(
            Effect.withSpan("MailSettingsApi.requestPermission"),
            Effect.annotateLogs({
              accountId: payload.accountId,
              capability: payload.capability,
            })
          )
        )
        .handle("reimport", ({ path }) =>
          Effect.gen(function* () {
            const accepted = yield* settings
              .reimport(yield* CurrentMember, path.mailboxId)
              .pipe(Effect.orDie);
            if (!accepted) {
              return yield* new HttpApiError.NotFound();
            }
          }).pipe(
            Effect.withSpan("MailSettingsApi.reimport"),
            Effect.annotateLogs({ mailboxId: path.mailboxId })
          )
        );
    })
);
