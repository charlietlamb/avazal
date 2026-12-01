import type {
  Draft,
  DraftBefore,
  ThreadDetail,
  ThreadDraft,
} from "@avazal/schema/mail/ai";
import { cn } from "@avazal/ui/lib/utils";
import { ArrowCounterClockwiseIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { COMPOSER_CARD } from "@/components/chat/composer/frame/composer-card-class";
import { AttachmentChips } from "@/components/mail/attachments/attachment-chips";
import { DropOverlay } from "@/components/mail/compose/drop-overlay";
import { MailTool } from "@/components/mail/compose/mail-tool";
import { MailToolbar } from "@/components/mail/compose/mail-toolbar";
import { ReplyRecipientRows } from "@/components/mail/compose/recipients/reply-recipient-rows";
import { DraftEditor } from "@/components/mail/drafts/draft-editor";
import { DraftHeader } from "@/components/mail/drafts/draft-header";
import { DraftNotice } from "@/components/mail/drafts/draft-notice";
import { DraftSignature } from "@/components/mail/drafts/draft-signature";
import { DraftedBy } from "@/components/mail/drafts/drafted-by";
import { RedraftChip } from "@/components/mail/drafts/redraft-chip";
import { TimesStrip } from "@/components/mail/scheduling/times-strip";
import { gapsNote } from "@/mail/drafts/draft-note";
import { staleNote } from "@/mail/drafts/draft-view";
import { useDraftComposer } from "@/mail/drafts/use-draft-composer";

export function DraftComposer({
  before,
  content,
  detail,
  draft,
  now,
}: {
  readonly before: DraftBefore | null;
  readonly content: Draft;
  readonly detail: ThreadDetail;
  readonly draft: ThreadDraft;
  readonly now: Date;
}) {
  const stale = before !== null;
  const composer = useDraftComposer({ content, detail, draft, stale });
  const [editingRecipients, setEditingRecipients] = useState(false);
  if (composer.sent) {
    return <DraftNotice>Reply sent.</DraftNotice>;
  }
  const { attachments } = composer;
  return (
    <section
      aria-label="Reply"
      className={cn(COMPOSER_CARD, "relative")}
      data-design="composer"
      {...composer.focusWithin}
      {...(stale ? {} : attachments.dropzone)}
    >
      {attachments.dragging ? <DropOverlay /> : null}
      <DraftHeader
        onEditRecipients={() => setEditingRecipients(true)}
        recipients={composer.recipients}
      >
        {before ? (
          <RedraftChip
            note={staleNote(before, now)}
            onKeep={composer.keep}
            onRedraft={composer.regenerate}
          />
        ) : (
          <DraftedBy />
        )}
      </DraftHeader>
      {editingRecipients ? (
        <ReplyRecipientRows recipients={composer.recipients} />
      ) : null}
      <div className="max-w-190 px-3.5 pt-2 pb-1.5">
        <DraftEditor {...composer.surface} stale={stale} />
        {composer.objectMenu}
        <DraftSignature signature={draft.signature} />
        <TimesStrip
          className="mt-3.5"
          missing={composer.missingTimes}
          offered={composer.offered}
        />
        <AttachmentChips
          chips={attachments.chips}
          className="pt-2"
          onRemove={attachments.dismiss}
        />
      </div>
      <MailToolbar
        blocked={stale || composer.blocked}
        notice={composer.note ?? (stale ? null : gapsNote(composer.emptyGaps))}
        onAttach={attachments.add}
        onSchedule={composer.schedule}
        onSend={composer.attemptSend}
        sending={composer.send.isPending}
      >
        <MailTool aria-label="Redraft" onClick={composer.regenerate}>
          <ArrowCounterClockwiseIcon />
        </MailTool>
      </MailToolbar>
    </section>
  );
}
