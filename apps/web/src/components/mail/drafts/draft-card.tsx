import type {
  Draft,
  DraftBefore,
  ThreadDetail,
  ThreadDraft,
} from "@avazal/schema/mail/ai";
import { cn } from "@avazal/ui/lib/utils";
import { AttachmentChips } from "@/components/mail/attachments/attachment-chips";
import { DropOverlay } from "@/components/mail/compose/drop-overlay";
import { ReplyRecipientRows } from "@/components/mail/compose/recipients/reply-recipient-rows";
import { SendConfirmDialog } from "@/components/mail/compose/send-confirm-dialog";
import { SendWarnings } from "@/components/mail/compose/send-warnings";
import { ComposingDraftFooter } from "@/components/mail/drafts/composing-draft-footer";
import { DraftEditor } from "@/components/mail/drafts/draft-editor";
import { DraftFooter } from "@/components/mail/drafts/draft-footer";
import { DraftNotice } from "@/components/mail/drafts/draft-notice";
import { DraftSignature } from "@/components/mail/drafts/draft-signature";
import { StaleBanner } from "@/components/mail/reader/stale-banner";
import { TimesStrip } from "@/components/mail/scheduling/times-strip";
import { useDraftComposer } from "@/mail/drafts/use-draft-composer";

export const CARD =
  "relative flex flex-col overflow-clip rounded-md border-thin border-ring-line bg-fill-card";

export function DraftCard({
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
  if (composer.sent) {
    return <DraftNotice>Reply sent.</DraftNotice>;
  }
  const { attachments } = composer;
  const compact = composer.composing && !stale;
  return (
    <section
      aria-label="Draft"
      className={cn(CARD, compact && "mt-1")}
      data-design={compact ? "composer" : "draft-card"}
      {...composer.focusWithin}
      {...(stale ? {} : attachments.dropzone)}
    >
      {attachments.dragging ? <DropOverlay /> : null}
      <ReplyRecipientRows recipients={composer.recipients} />
      {before ? (
        <StaleBanner
          before={before}
          detail={detail}
          now={now}
          onRegenerate={composer.regenerate}
        />
      ) : null}
      <div
        className={cn("px-3.5 pt-3.5", compact ? "min-h-18 pb-2" : "pb-3.5")}
      >
        <DraftEditor {...composer.surface} stale={stale} />
        {composer.objectMenu}
        <DraftSignature signature={draft.signature} />
        <TimesStrip
          className="mt-3.5"
          draftId={draft.id}
          missing={composer.missingTimes}
          offered={composer.offered}
        />
        <AttachmentChips
          chips={attachments.chips}
          className="mt-3.5"
          onRemove={attachments.dismiss}
        />
      </div>
      {composer.sendIssues.length > 0 ? (
        <div className="px-3.5 pb-1">
          <SendWarnings issues={composer.sendIssues} />
        </div>
      ) : null}
      <SendConfirmDialog {...composer.sendDialog} />
      {compact ? (
        <ComposingDraftFooter
          blocked={composer.blocked}
          note={composer.note}
          onAttach={attachments.add}
          onSend={composer.attemptSend}
          recipients={composer.recipients.summary}
          sending={composer.send.isPending}
          stale={stale}
        />
      ) : (
        <DraftFooter
          blocked={composer.blocked}
          note={composer.note}
          onSend={composer.attemptSend}
          sending={composer.send.isPending}
          stale={stale}
        />
      )}
    </section>
  );
}
