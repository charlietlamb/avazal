import type { MemberStatus } from "@avazal/schema/chat/chat";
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
  return open ? <StatusForm onClose={onClose} status={status} /> : null;
}
