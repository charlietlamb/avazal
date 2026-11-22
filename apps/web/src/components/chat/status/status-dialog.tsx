import type { MemberStatus } from "@avazal/schema/chat/chat";
import { DialogPresence } from "@avazal/ui/components/ui/dialog/dialog-presence";
import { StatusForm } from "@/components/chat/status/status-form";

export function StatusDialog({
  onClose,
  open,
  status,
}: {
  readonly onClose: () => void;
  readonly open: boolean;
  readonly status: MemberStatus | null;
}) {
  return (
    <DialogPresence value={open}>
      {() => <StatusForm onClose={onClose} status={status} />}
    </DialogPresence>
  );
}
