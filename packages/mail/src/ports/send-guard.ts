import type { Acknowledgement } from "@avazal/schema/deliverability";
import type { Session } from "@avazal/schema/mail";
import { Context, Effect, Layer } from "effect";
import type { MailAccountId } from "../domain/account";
import type { SendRefused, SendUnconfirmed } from "../domain/errors";
import type { OutgoingEmail } from "../domain/outgoing";

export interface GuardedSend {
  readonly accountId: MailAccountId;
  readonly acknowledged: readonly Acknowledgement[];
  readonly email: OutgoingEmail;
  readonly timeZone: string | undefined;
}

export interface GuardedSlot {
  readonly sendAt: Date | undefined;
}

export interface SendGuardShape {
  readonly review: (
    actor: Session,
    send: GuardedSend
  ) => Effect.Effect<GuardedSlot, SendRefused | SendUnconfirmed>;
}

export class SendGuard extends Context.Tag("@avazal/mail/SendGuard")<
  SendGuard,
  SendGuardShape
>() {}

export const SendGuardAllow = Layer.succeed(
  SendGuard,
  SendGuard.of({ review: () => Effect.succeed({ sendAt: undefined }) })
);
