import { Database } from "@avazal/db/client";
import { grantsOf } from "@avazal/schema/deliverability";
import { SenderOverride } from "@avazal/schema/mail-ai";
import type {
  ConnectedMailbox,
  SenderRule,
} from "@avazal/schema/mail-settings";
import type { Session } from "@avazal/schema/principal";
import { Context, Effect, Layer, Schema } from "effect";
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

const decodeOverride = Schema.decodeUnknownSync(SenderOverride);

export const MailSettingsLive = Layer.effect(
  MailSettings,
  Effect.gen(function* () {
    const db = yield* Database;
    const senderOverrides = yield* ownedSenderOverrides;
    return MailSettings.of({
      mailboxes: (owner) =>
        Effect.promise(() => ownedMailboxes(db, owner)).pipe(
          Effect.map((rows) =>
            rows.map(
              ({ providerId, providerAccountId, scope, ...mailbox }) => ({
                ...mailbox,
                connection:
                  providerId && providerAccountId
                    ? { providerId, accountId: providerAccountId }
                    : null,
                grants: grantsOf(scope),
              })
            )
          ),
          Effect.withSpan("MailSettings.mailboxes"),
          Effect.annotateLogs({ userId: owner.userId })
        ),
      senders: (owner) =>
        senderOverrides(owner).pipe(
          Effect.map((rows) =>
            rows.map(({ action, ...rule }) => ({
              ...rule,
              override: decodeOverride(action),
            }))
          ),
          Effect.withSpan("MailSettings.senders"),
          Effect.annotateLogs({ userId: owner.userId })
        ),
    });
  })
);
