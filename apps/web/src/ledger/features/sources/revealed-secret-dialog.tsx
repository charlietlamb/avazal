import { Button } from "@/ledger/components/controls/button";
import { Dialog } from "@/ledger/components/dialog/dialog";
import { CopyBox } from "@/ledger/features/settings/api-keys/copy-box";
import { useRevealedSecret } from "@/ledger/features/sources/revealed-secret";

export function RevealedSecretDialog({
  sourceId,
}: {
  readonly sourceId: string;
}) {
  const { secret, dismiss } = useRevealedSecret(sourceId);
  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open) {
          dismiss();
        }
      }}
      open={secret !== undefined}
    >
      <Dialog.Popup className="w-120">
        <Dialog.Header>
          Copy the signing secret. It won't be shown again
        </Dialog.Header>
        <CopyBox
          className="w-full"
          label="signing secret"
          value={secret ?? ""}
        />
        <div className="flex items-center justify-end pt-1">
          <Dialog.Close render={<Button variant="primary" />}>
            Done
          </Dialog.Close>
        </div>
      </Dialog.Popup>
    </Dialog>
  );
}
