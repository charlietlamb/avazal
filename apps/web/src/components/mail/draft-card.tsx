import type { Draft, Thread } from "@avazal/schema/mail";
import { DraftAddressRow } from "@/components/mail/draft-address-row";
import { DraftBody } from "@/components/mail/draft-body";
import { DraftFooter } from "@/components/mail/draft-footer";
import { StaleBanner } from "@/components/mail/stale-banner";
import { staleNote } from "@/mail/draft-stale";
import { mailClient } from "@/mail/mail-queries";

export function DraftCard({
  thread,
  draft,
}: {
  readonly thread: Thread;
  readonly draft: Draft;
}) {
  const note = staleNote(thread, mailClient.self, mailClient.now());
  const stale = note !== null;
  const hasBcc = draft.bcc.length > 0;
  return (
    <section
      aria-label="Draft"
      className="flex flex-col overflow-clip rounded-[10px] bg-raised shadow-card"
    >
      <DraftAddressRow
        aligned={hasBcc}
        aside="Draft"
        contacts={draft.to}
        label={draft.kind === "reply_all" ? "Reply all" : "To"}
        tone="primary"
      />
      {hasBcc ? (
        <DraftAddressRow
          aligned
          aside={draft.bccNote}
          contacts={draft.bcc}
          label="Bcc"
          tone="secondary"
        />
      ) : null}
      {note ? <StaleBanner note={note} thread={thread} /> : null}
      <DraftBody draft={draft} stale={stale} threadId={thread.id} />
      <DraftFooter stale={stale} threadId={thread.id} />
    </section>
  );
}
