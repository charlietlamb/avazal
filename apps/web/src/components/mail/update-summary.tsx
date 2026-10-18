import type { Thread } from "@avazal/schema/mail";
import { KeyFactsTable } from "@/components/mail/key-facts-table";
import { NoReplyCard } from "@/components/mail/no-reply-card";
import { UpdateOriginalEmail } from "@/components/mail/update-original-email";
import { mailClient } from "@/mail/mail-queries";
import { latestMessage } from "@/mail/thread";
import { updateSenderLine } from "@/mail/update-sender-line";

export function UpdateSummary({ thread }: { readonly thread: Thread }) {
  const message = latestMessage(thread);
  return (
    <>
      <p className="-mt-2.5 text-[13px] text-ink-muted leading-4">
        {updateSenderLine(thread, mailClient.now())}
      </p>
      <KeyFactsTable facts={thread.keyFacts ?? []} />
      {message ? <UpdateOriginalEmail message={message} /> : null}
      <NoReplyCard thread={thread} />
    </>
  );
}
