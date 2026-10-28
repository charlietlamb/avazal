import {
  CheckCircleIcon,
  CircleIcon,
  CircleNotchIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import type { AppTask } from "@/chat/app-content/app-content";

const STATUS = {
  complete: { Icon: CheckCircleIcon, label: "Complete" },
  in_progress: { Icon: CircleNotchIcon, label: "In progress" },
  pending: { Icon: CircleIcon, label: "Pending" },
  error: { Icon: WarningCircleIcon, label: "Failed" },
};
export function TaskStatus({ status }: { readonly status: AppTask["status"] }) {
  const { Icon, label } = STATUS[status];
  return (
    <span className="inline-flex size-4 shrink-0 items-center text-ink-muted">
      <Icon aria-hidden="true" className="size-4" />
      <span className="sr-only">{label}</span>
    </span>
  );
}
