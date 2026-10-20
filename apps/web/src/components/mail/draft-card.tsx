import type {
  Draft,
  DraftBefore,
  ThreadDetail,
  ThreadDraft,
} from "@avazal/schema/mail-ai";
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
import { useDraftComposer } from "@/mail/use-draft-composer";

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
  if (composer.send.isSuccess) {
    return <DraftNotice>Reply sent.</DraftNotice>;
  }
  const { to, cc } = draft.recipients;
  const { attachments } = composer;
  return (
    <section
      aria-label="Draft"
      className="relative flex flex-col overflow-clip rounded-[10px] bg-raised shadow-card"
      {...(stale ? {} : attachments.dropzone)}
    >
      {attachments.dragging ? <DropOverlay /> : null}
      <DraftAddressRow
        addresses={to}
        aligned={cc.length > 0}
        aside="Draft"
        label="To"
        tone="primary"
      />
      {cc.length > 0 ? (
        <DraftAddressRow addresses={cc} aligned label="Cc" tone="secondary" />
      ) : null}
      {before ? (
        <StaleBanner
          before={before}
          detail={detail}
          now={now}
          onRegenerate={composer.regenerate}
        />
      ) : null}
      <div className="px-3.5 pt-3.5 pb-4">
        <DraftEditor {...composer.surface} stale={stale} />
        <DraftSignature signature={draft.signature} />
        <AttachmentChips
          chips={attachments.chips}
          className="mt-3.5"
          onRemove={attachments.dismiss}
        />
      </div>
      {composer.sendWarnings.length > 0 ? (
        <div className="px-3.5 pb-1">
          <SendWarnings warnings={composer.sendWarnings} />
        </div>
      ) : null}
      <SendConfirmDialog {...composer.sendDialog} />
      <DraftFooter
        detail={detail}
        onAttach={attachments.add}
        onRegenerate={composer.regenerate}
        onSchedule={composer.scheduleSend}
        onSend={composer.attemptSend}
        reason={composer.reason}
        regenerationFailed={draft.regenerationFailedAt !== null}
        sendFailed={composer.sendFailed}
        sending={composer.send.isPending}
        stale={stale}
      />
    </section>
  );
}
