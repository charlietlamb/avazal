import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogPanel } from "@avazal/ui/components/dialog-frame/dialog-panel";
import { DialogPresence } from "@avazal/ui/components/ui/dialog/dialog-presence";
import { CopyBox } from "@/ledger/features/settings/api-keys/copy-box";
import { useRevealedSecret } from "@/ledger/features/sources/revealed-secret";

export function RevealedSecretDialog({
  sourceId,
}: {
  readonly sourceId: string;
}) {
  const { secret, dismiss } = useRevealedSecret(sourceId);
  return (
    <DialogPresence value={secret}>
      {(value) => (
        <DialogPanel
          description="It won't be shown again."
          onClose={dismiss}
          title="Copy the signing secret"
          width="form"
        >
          <CopyBox className="w-full" label="signing secret" value={value} />
          <DialogFooter label="Done" onConfirm={dismiss} />
        </DialogPanel>
      )}
    </DialogPresence>
  );
}
