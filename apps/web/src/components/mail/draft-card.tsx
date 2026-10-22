import type {
  Draft,
  DraftBefore,
  ThreadDetail,
  ThreadDraft,
} from "@avazal/schema/mail-ai";
import { cn } from "@avazal/ui/lib/utils";
import { AttachmentChips } from "@/components/mail/attachment-chips";
import { DraftAddressRow } from "@/components/mail/draft-address-row";
import { DraftEditor } from "@/components/mail/draft-editor";
import { DraftFooter } from "@/components/mail/draft-footer";
import { DraftNotice } from "@/components/mail/draft-notice";
import { DraftSignature } from "@/components/mail/draft-signature";
import { DropOverlay } from "@/components/mail/drop-overlay";
import { SendConfirmDialog } from "@/components/mail/send-confirm-dialog";
import { SendWarnings } from "@/components/mail/send-warnings";
import { StaleBanner } from "@/components/mail/stale-banner";
import { TimesStrip } from "@/components/mail/times-strip";
import { recipientNames } from "@/mail/addresses";
import { useDraftComposer } from "@/mail/use-draft-composer";

export const CARD =
  "relative flex flex-col overflow-clip rounded-md border-[0.5px] border-ring-line bg-fill-card";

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
  const { to, cc } = draft.recipients;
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
      {compact ? null : <DraftAddressRow addresses={to} label="To" />}
      {compact || cc.length === 0 ? null : (
        <DraftAddressRow addresses={cc} label="Cc" />
      )}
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
      <DraftFooter
        blocked={composer.blocked}
        compact={compact}
        note={composer.note}
        onAttach={attachments.add}
        onSend={composer.attemptSend}
        recipients={`To ${recipientNames([...to, ...cc])}`}
        sending={composer.send.isPending}
        stale={stale}
      />
    </section>
  );
}
