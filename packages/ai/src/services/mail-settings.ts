import { MailAccounts } from "@avazal/mail/repositories/accounts/mail-accounts";
import { MailJobs } from "@avazal/mail/services/mail-jobs";
import { MailAccountId } from "@avazal/schema/mail/events";
import type {
  ConnectedMailbox,
  SenderRule,
} from "@avazal/schema/mail/settings";
import type { Session } from "@avazal/schema/principal";
import type { Transient } from "@avazal/schema/providers/errors";
import { Clock, Context, Effect, Layer, Option, Schema } from "effect";
import {
  ownedMailboxes,
  ownedSenderOverrides,
} from "../repositories/settings/mail-settings-rows";

const REIMPORTABLE = new Set(["Live", "Backfilling", "Degraded"]);
const mailboxIdOf = Schema.decodeUnknownOption(MailAccountId);

export interface MailSettingsShape {
  readonly mailboxes: (
    owner: Session
  ) => Effect.Effect<readonly ConnectedMailbox[]>;
  readonly reimport: (
    owner: Session,
    mailboxId: string
  ) => Effect.Effect<boolean, Transient>;
  readonly requestPermission: (
    owner: Session,
    accountId: string | undefined
  ) => Effect.Effect<boolean>;
  readonly senders: (owner: Session) => Effect.Effect<readonly SenderRule[]>;
}

export class MailSettings extends Context.Tag("@avazal/ai/MailSettings")<
  MailSettings,
  MailSettingsShape
>() {}

export const MailSettingsLive = Layer.effect(
  MailSettings,
  Effect.gen(function* () {
    const mailboxes = yield* ownedMailboxes;
    const senderOverrides = yield* ownedSenderOverrides;
    const jobs = yield* MailJobs;
    const accounts = yield* MailAccounts;

    const reimport = (owner: Session, mailboxId: string) =>
      Effect.gen(function* () {
        const owned = yield* mailboxes(owner);
        const reimportable = owned.some(
          (mailbox) =>
            mailbox.id === mailboxId && REIMPORTABLE.has(mailbox.status)
        );
        const accountId = mailboxIdOf(mailboxId);
        if (!reimportable || Option.isNone(accountId)) {
          return false;
        }
        yield* jobs.enqueue({
          _tag: "BackfillPage",
          accountId: accountId.value,
          phase: "headers",
        });
        return true;
      }).pipe(
        Effect.withSpan("MailSettings.reimport"),
        Effect.annotateLogs({ userId: owner.userId, mailboxId })
      );

    const requestPermission = (owner: Session, accountId: string | undefined) =>
      Effect.gen(function* () {
        const mailbox =
          accountId === undefined
            ? Option.some(undefined)
            : mailboxIdOf(accountId);
        if (Option.isNone(mailbox)) {
          return false;
        }
        return yield* accounts.requestPermission(
          owner,
          mailbox.value,
          new Date(yield* Clock.currentTimeMillis)
        );
      }).pipe(
        Effect.withSpan("MailSettings.requestPermission"),
        Effect.annotateLogs({ userId: owner.userId, accountId })
      );

    return MailSettings.of({
      mailboxes: (owner) =>
        mailboxes(owner).pipe(
          Effect.withSpan("MailSettings.mailboxes"),
          Effect.annotateLogs({ userId: owner.userId })
        ),
      senders: (owner) =>
        senderOverrides(owner).pipe(
          Effect.withSpan("MailSettings.senders"),
          Effect.annotateLogs({ userId: owner.userId })
        ),
      reimport,
      requestPermission,
    });
  })
);
