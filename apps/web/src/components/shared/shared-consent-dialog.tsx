import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { DialogPresence } from "@avazal/ui/components/ui/dialog/dialog-presence";
import { connectChat } from "@/chat/connect/connect-chat";
import { holdEdit, takeEdit } from "@/components/shared/pending-edit";
import { consentLine } from "@/components/shared/shared-copy";
import type { ConsentAsk } from "@/components/shared/shared-surfaces";
import { currentPath } from "@/lib/auth/auth-client";

const LEAVING = new Promise<never>(() => undefined);

const consent = ({ edit }: ConsentAsk) => {
  holdEdit(sessionStorage, edit);
  return connectChat("slack", currentPath()).then(
    () => LEAVING,
    (error: unknown) => {
      takeEdit(sessionStorage, edit.fileId);
      throw error;
    }
  );
};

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
          onConfirm={() => consent(shown)}
          title="Let Avazal edit Slack lists as you."
        />
      )}
    </DialogPresence>
  );
}
