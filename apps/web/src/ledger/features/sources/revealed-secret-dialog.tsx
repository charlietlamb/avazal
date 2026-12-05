import {
  Dialog,
  DialogClose,
  DialogContent,
} from "@avazal/ui/components/ui/dialog/dialog";
import { Button } from "@/ledger/components/controls/button";
import { DialogHeader } from "@/ledger/components/dialog/dialog-header";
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
      <DialogContent className="w-120" look="display">
        <DialogHeader>
          Copy the signing secret. It won't be shown again
        </DialogHeader>
        <CopyBox
          className="w-full"
          label="signing secret"
          value={secret ?? ""}
        />
        <div className="flex items-center justify-end pt-1">
          <DialogClose render={<Button variant="primary" />}>Done</DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
