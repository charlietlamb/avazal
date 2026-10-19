import type { ScheduledSend } from "@avazal/schema/outbox-api";
import { formatAddress } from "@avazal/schema/recipient";
import { type ComposeSummary, summarizeCompose } from "@/mail/compose-summary";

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
