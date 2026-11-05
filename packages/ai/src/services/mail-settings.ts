import type {
  ConnectedMailbox,
  SenderRule,
} from "@avazal/schema/mail-settings";
import type { Session } from "@avazal/schema/principal";
import { Context, Effect, Layer } from "effect";
import {
  ownedMailboxes,
  ownedSenderOverrides,
} from "../repositories/mail-settings-rows";

export interface MailSettingsShape {
  readonly mailboxes: (
    owner: Session
  ) => Effect.Effect<readonly ConnectedMailbox[]>;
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
    });
  })
);
