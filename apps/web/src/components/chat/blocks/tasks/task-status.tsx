import { cn, SPIN } from "@avazal/ui/lib/utils";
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
    <span
      className={cn(
        "inline-flex size-3.5 shrink-0 items-center text-ink-faint",
        status === "in_progress" && "text-ink-secondary",
        status === "error" && "text-warning"
      )}
    >
      <Icon
        aria-hidden="true"
        className={cn("size-3.5", status === "in_progress" && SPIN)}
      />
      <span className="sr-only">{label}</span>
    </span>
  );
}
