import type { ScheduledSend } from "@avazal/schema/outbox-api";
import { MessageAttachments } from "@/components/mail/message-attachments";
import { ReaderHeader } from "@/components/mail/reader-header";
import { ScheduledBanner } from "@/components/mail/scheduled-banner";
import { scheduledRecipients } from "@/mail/scheduled-summary";

export function ScheduledReader({ send }: { readonly send: ScheduledSend }) {
  return (
    <>
      <ReaderHeader />
      <ScheduledBanner send={send} />
      <article
        className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-8 pt-8 pb-10 xl:pr-[120px] xl:pl-10"
        key={send.id}
      >
        <h1 className="text-balance font-semibold text-[24px] text-ink leading-[30px] tracking-[-0.02em] [overflow-wrap:anywhere]">
          {send.subject || "(no subject)"}
        </h1>
        <p className="text-[13px] text-ink-muted leading-4">
          To {scheduledRecipients(send).join(", ")}
        </p>
        <p className="whitespace-pre-wrap text-[14px] text-ink-body leading-[22px] [overflow-wrap:anywhere]">
          {send.body}
        </p>
        <MessageAttachments attachments={send.attachments} messageId={null} />
      </article>
    </>
  );
}
