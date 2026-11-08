import type { ScheduledSend } from "@avazal/schema/mail/api/outbox";
import { formatAddress } from "@avazal/schema/mail/sending/recipient";
import {
  type ComposeSummary,
  summarizeCompose,
} from "@/mail/compose/compose-summary";

export const scheduledRecipients = (send: ScheduledSend) =>
  send.to.map(({ email, name }) =>
    name ? formatAddress({ name, email }) : email
  );

export const summarizeScheduled = (send: ScheduledSend): ComposeSummary =>
  summarizeCompose({
    to: scheduledRecipients(send),
    cc: [],
    bcc: [],
    subject: send.subject,
    body: send.body,
  });
