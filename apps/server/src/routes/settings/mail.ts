import { MailSettings } from "@avazal/ai/mail-settings";
import { CurrentSession } from "@avazal/schema/mail";
import { Effect } from "effect";

export const listMailboxes = () =>
  Effect.gen(function* () {
    return yield* (yield* MailSettings).mailboxes(yield* CurrentSession);
  }).pipe(Effect.withSpan("MailSettingsApi.mailboxes"));

export const listSenders = () =>
  Effect.gen(function* () {
    return yield* (yield* MailSettings).senders(yield* CurrentSession);
  }).pipe(Effect.withSpan("MailSettingsApi.senders"));
