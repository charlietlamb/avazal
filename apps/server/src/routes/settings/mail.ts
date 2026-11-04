import { MailSettings } from "@avazal/ai/mail-settings";
import { MailAccountId } from "@avazal/mail/account";
import { MailJobs } from "@avazal/mail/mail-jobs";
import { AvazalApi } from "@avazal/schema/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder, HttpApiError } from "@effect/platform";
import { Effect, Option, Schema } from "effect";

const REIMPORTABLE = new Set(["Live", "Backfilling", "Degraded"]);
const mailboxIdOf = Schema.decodeUnknownOption(MailAccountId);

export const MailSettingsApiLive = HttpApiBuilder.group(
  AvazalApi,
  "mailSettings",
  (handlers) =>
    Effect.gen(function* () {
      const settings = yield* MailSettings;
      const jobs = yield* MailJobs;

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
        .handle("reimport", ({ path }) =>
          Effect.gen(function* () {
            const mailboxes = yield* settings.mailboxes(yield* CurrentMember);
            const reimportable = mailboxes.some(
              (mailbox) =>
                mailbox.id === path.mailboxId &&
                REIMPORTABLE.has(mailbox.status)
            );
            const accountId = mailboxIdOf(path.mailboxId);
            if (!reimportable || Option.isNone(accountId)) {
              return yield* new HttpApiError.NotFound();
            }
            yield* jobs
              .enqueue({
                _tag: "BackfillPage",
                accountId: accountId.value,
                phase: "headers",
              })
              .pipe(Effect.orDie);
          }).pipe(
            Effect.withSpan("MailSettingsApi.reimport"),
            Effect.annotateLogs({ mailboxId: path.mailboxId })
          )
        );
    })
);
