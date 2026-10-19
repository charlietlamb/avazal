import type { SendRefused, SendUnconfirmed } from "@avazal/mail/errors";
import type { BlockId, SendBlock } from "@avazal/schema/deliverability";
import {
  AttachmentBlocked,
  RecipientSuppressed,
  SenderAuthFailing,
  SendLimitReached,
  SendNeedsConfirmation,
} from "@avazal/schema/send-errors";
import { Effect } from "effect";

const REFUSALS: Record<
  BlockId,
  (
    block: SendBlock
  ) =>
    | RecipientSuppressed
    | SenderAuthFailing
    | SendLimitReached
    | AttachmentBlocked
    | SendNeedsConfirmation
> = {
  recipient_suppressed: ({ message }) => new RecipientSuppressed({ message }),
  sender_auth_failing: ({ message }) => new SenderAuthFailing({ message }),
  send_limit_reached: ({ message }) => new SendLimitReached({ message }),
  blocked_attachment: ({ message }) => new AttachmentBlocked({ message }),
  recipient_domain_unreachable: (block) =>
    new SendNeedsConfirmation({ blocks: [block] }),
  unsafe_link: (block) => new SendNeedsConfirmation({ blocks: [block] }),
};

export const sendRefused = ({ block }: SendRefused) =>
  Effect.fail(REFUSALS[block.id](block));

export const sendUnconfirmed = ({ blocks }: SendUnconfirmed) =>
  Effect.fail(new SendNeedsConfirmation({ blocks }));
