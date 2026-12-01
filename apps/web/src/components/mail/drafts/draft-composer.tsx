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
import { DraftCollapsed } from "@/components/mail/drafts/draft-collapsed";
import { DraftEditor } from "@/components/mail/drafts/draft-editor";
import { DraftHeader } from "@/components/mail/drafts/draft-header";
import { DraftSignature } from "@/components/mail/drafts/draft-signature";
import { DraftStaleActions } from "@/components/mail/drafts/draft-stale-actions";
import { DraftedBy } from "@/components/mail/drafts/drafted-by";
import { ReplyModeMenu } from "@/components/mail/drafts/reply-mode-menu";
import { TimesStrip } from "@/components/mail/scheduling/times-strip";
import { firstName } from "@/mail/compose/recipients/addresses";
import { useForwardMessage } from "@/mail/compose/use-forward-message";
import { gapsNote } from "@/mail/drafts/draft-note";
import { replyName, staleNote } from "@/mail/drafts/draft-view";
import { useDraftComposer } from "@/mail/drafts/use-draft-composer";
import { useMailActions } from "@/mail/threads/mail-actions";

export function DraftComposer({
  before,
  content,
  detail,
  draft,
}: {
  readonly before: DraftBefore | null;
  readonly content: Draft;
  readonly detail: ThreadDetail;
  readonly draft: ThreadDraft;
}) {
  const stale = before !== null;
  const composer = useDraftComposer({ content, detail, draft, stale });
  const forward = useForwardMessage();
  const { drafts } = useMailActions();
  const [editingRecipients, setEditingRecipients] = useState(false);
  const name = replyName(detail);
  if (composer.sent) {
    return (
      <DraftCollapsed
        action="Draft reply"
        name={name}
        onDraft={() => drafts.request(detail)}
      />
    );
  }
  const { attachments, recipients } = composer;
  return (
    <section
      aria-label="Draft"
      className={cn(COMPOSER_CARD, "relative")}
      data-design="composer"
      {...composer.focusWithin}
      {...(stale ? {} : attachments.dropzone)}
    >
      {attachments.dragging ? <DropOverlay /> : null}
      <DraftHeader
        lead={
          <ReplyModeMenu
            canChoose={recipients.canChoose}
            mode={recipients.mode}
            name={firstName(name)}
            onChoose={recipients.choose}
            onEditRecipients={() => setEditingRecipients(true)}
            onForward={() => forward(detail)}
          />
        }
        summary={recipients.summary}
      >
        {before ? (
          <DraftStaleActions
            note={staleNote(before)}
            onKeep={composer.keep}
            onRedraft={composer.regenerate}
          />
        ) : (
          <DraftedBy />
        )}
      </DraftHeader>
      {editingRecipients ? (
        <ReplyRecipientRows recipients={recipients} />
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
        notice={
          composer.note ??
          gapsNote({
            composing: composer.composing,
            gaps: composer.emptyGaps,
            stale,
          })
        }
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
