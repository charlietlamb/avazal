import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { DialogPresence } from "@avazal/ui/components/ui/dialog/dialog-presence";
import { holdEdit } from "@/components/shared/pending-edit";
import { consentLine } from "@/components/shared/shared-copy";
import type { ConsentAsk } from "@/components/shared/shared-surfaces";
import { startChatConnect } from "@/errors/show-error-toast";
import { currentPath } from "@/lib/auth/auth-client";

export function SharedConsentDialog({
  ask,
  onClose,
}: {
  readonly ask: ConsentAsk | null;
  readonly onClose: () => void;
}) {
  return (
    <DialogPresence value={ask}>
      {(shown) => (
        <ConfirmDialog
          cancelLabel="Not now"
          confirmLabel="Continue with Slack"
          description={consentLine(shown.edit)}
          onClose={() => {
            shown.decline();
            onClose();
          }}
          onConfirm={() => {
            holdEdit(sessionStorage, shown.edit);
            startChatConnect("slack", currentPath());
          }}
          title="Let Avazal edit Slack lists as you."
        />
      )}
    </DialogPresence>
  );
}
