import { MailSettings } from "@avazal/ai/mail-settings";
import { MailAccountId } from "@avazal/mail/account";
import { MailJobs } from "@avazal/mail/mail-jobs";
import { CurrentSession } from "@avazal/schema/principal";
import { HttpApiError } from "@effect/platform";
import { Effect, Option, Schema } from "effect";

const REIMPORTABLE = new Set(["Live", "Backfilling", "Degraded"]);
const mailboxIdOf = Schema.decodeUnknownOption(MailAccountId);

export const listMailboxes = () =>
  Effect.gen(function* () {
    return yield* (yield* MailSettings).mailboxes(yield* CurrentSession);
  }).pipe(Effect.withSpan("MailSettingsApi.mailboxes"));

export const listSenders = () =>
  Effect.gen(function* () {
    return yield* (yield* MailSettings).senders(yield* CurrentSession);
  }).pipe(Effect.withSpan("MailSettingsApi.senders"));

export const reimportMailbox = ({
  path,
}: {
  readonly path: { readonly mailboxId: string };
}) =>
  Effect.gen(function* () {
    const mailboxes = yield* (yield* MailSettings).mailboxes(
      yield* CurrentSession
    );
    const mailbox = mailboxes.find(
      (candidate) =>
        candidate.id === path.mailboxId && REIMPORTABLE.has(candidate.status)
    );
    const accountId = Option.getOrUndefined(mailboxIdOf(path.mailboxId));
    if (mailbox === undefined || accountId === undefined) {
      return yield* new HttpApiError.NotFound();
    }
    yield* (yield* MailJobs)
      .enqueue({ _tag: "BackfillPage", accountId, phase: "headers" })
      .pipe(Effect.orDie);
  }).pipe(
    Effect.withSpan("MailSettingsApi.reimport"),
    Effect.annotateLogs({ mailboxId: path.mailboxId })
  );
