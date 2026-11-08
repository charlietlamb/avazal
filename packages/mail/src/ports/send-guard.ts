import type { MailAccountId } from "@avazal/schema/mail/events";
import type { Acknowledgement } from "@avazal/schema/mail/sending/deliverability";
import type { Session } from "@avazal/schema/principal";
import { Context, Effect, Layer } from "effect";
import type { SendRefused, SendUnconfirmed } from "../domain/errors";
import type { OutgoingEmail } from "../domain/mime/outgoing";

export interface GuardedSend {
  readonly accountId: MailAccountId;
  readonly acknowledged: readonly Acknowledgement[];
  readonly email: OutgoingEmail;
  readonly timeZone: string | undefined;
}

export interface SendGuardShape {
  readonly review: (
    actor: Session,
    send: GuardedSend
  ) => Effect.Effect<void, SendRefused | SendUnconfirmed>;
}

export class SendGuard extends Context.Tag("@avazal/mail/SendGuard")<
  SendGuard,
  SendGuardShape
>() {}

export const SendGuardAllow = Layer.succeed(
  SendGuard,
  SendGuard.of({ review: () => Effect.void })
);
