import type { ShareableRef } from "@avazal/schema/access/object-ref";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogPanel } from "@avazal/ui/components/dialog-frame/dialog-panel";
import { ShareContext } from "@/access/share-context";
import { nounOf } from "@/access/share-levels";
import { granteeLabel } from "@/access/share-recipients";
import { useShareDialog } from "@/access/use-share-dialog";
import { ShareAccessList } from "@/components/access/share/share-access-list";
import { ShareCardSection } from "@/components/access/share/share-card-section";
import { ShareFailure } from "@/components/access/share/share-failure";
import { ShareLevelMenu } from "@/components/access/share/share-level-menu";
import type { SharePreview } from "@/components/access/share/share-preview";
import { ShareRecipientField } from "@/components/access/share/share-recipient-field";

export function ShareDialog({
  onClose,
  preview,
  shareRef,
}: {
  readonly onClose: () => void;
  readonly preview: SharePreview;
  readonly shareRef: ShareableRef;
}) {
  const value = useShareDialog({ onClose, shareRef });
  const { actions, meta, state } = value;
  const canShare = state.grants.data?.access.canShare ?? true;
  const label =
    state.recipient === null
      ? "Share"
      : `Share with ${granteeLabel(state.recipient.to, state.recipient.name)}`;
  return (
    <ShareContext value={value}>
      <DialogPanel
        description={preview.description}
        onClose={onClose}
        pending={meta.share.isPending}
        title={`Share ${nounOf(shareRef)}`}
        width="picker"
      >
        <form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();
            actions.submit();
          }}
        >
          {canShare ? (
            <div className="flex items-center gap-2">
              <ShareRecipientField />
              <meta.form.Field name="level">
                {(field) => (
                  <ShareLevelMenu
                    label="Access level"
                    onChange={field.handleChange}
                    value={field.state.value}
                    variant="field"
                  />
                )}
              </meta.form.Field>
            </div>
          ) : (
            <p className="text-ink-subtle text-xs">
              {`Only people who can manage this ${nounOf(shareRef)} can share it.`}
            </p>
          )}
          <ShareAccessList />
          <ShareCardSection preview={preview} />
          <ShareFailure />
          <DialogFooter
            disabled={state.recipient === null || !canShare}
            label={label}
            onCancel={onClose}
            onConfirm={actions.submit}
            pending={meta.share.isPending}
            pendingLabel="Sharing…"
          />
        </form>
      </DialogPanel>
    </ShareContext>
  );
}
